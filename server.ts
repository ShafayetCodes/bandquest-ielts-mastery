import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getApiErrorDetails(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'AI examiner service requires a valid API key in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI examiner rate limit reached. Local offline scoring remains available immediately.',
    };
  }
  return {
    status: 502,
    message: 'AI examiner review is temporarily unavailable. Your local offline score is already saved.',
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(createGeminiClient()) });
  });

  // Stateless optional online AI Speaking Examiner review (zero storage cost)
  app.post('/api/ielts/evaluate-speaking', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online AI examiner is not configured. Use instant offline evaluation instead.',
      });
      return;
    }

    const { part, topic, promptText, transcript, durationSec } = req.body ?? {};
    if (typeof transcript !== 'string' || transcript.trim().length < 10) {
      res.status(400).json({ error: 'Please provide a spoken response of at least 10 characters.' });
      return;
    }

    const safeTranscript = transcript.trim().slice(0, 4000);
    const safePrompt = typeof promptText === 'string' ? promptText.slice(0, 600) : '';
    const safePart = typeof part === 'string' ? part.slice(0, 32) : 'Part 2';
    const safeTopic = typeof topic === 'string' ? topic.slice(0, 100) : 'General';
    const safeDuration = Number.isFinite(Number(durationSec)) ? Math.max(1, Math.min(600, Number(durationSec))) : 45;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a certified Senior IELTS Speaking Examiner. Grade candidate transcripts strictly on the official 0.0 to 9.0 IELTS band scale (in 0.5 increments). Be encouraging, concrete, and specific. Provide an upgraded Band 8.5 rewrite preserving the candidate’s ideas, plus one natural examiner follow-up question.',
        input: `IELTS Speaking ${safePart} (${safeTopic})\nPrompt: ${safePrompt}\nDuration: ${safeDuration} seconds\nCandidate Transcript:\n"""${safeTranscript}"""`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallBand: { type: 'number' },
              fluencyCoherence: { type: 'number' },
              lexicalResource: { type: 'number' },
              grammaticalRange: { type: 'number' },
              pronunciationDelivery: { type: 'number' },
              strengths: { type: 'array', items: { type: 'string' } },
              improvements: { type: 'array', items: { type: 'string' } },
              upgradedSample: { type: 'string' },
              examinerFollowUp: { type: 'string' },
            },
            required: [
              'overallBand',
              'fluencyCoherence',
              'lexicalResource',
              'grammaticalRange',
              'pronunciationDelivery',
              'strengths',
              'improvements',
              'upgradedSample',
              'examinerFollowUp',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Empty response from AI examiner.' });
        return;
      }
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const details = getApiErrorDetails(err);
      res.status(details.status).json({ error: details.message });
    }
  });

  // Stateless optional online AI Writing Examiner review
  app.post('/api/ielts/evaluate-writing', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online AI examiner is not configured. Use instant offline evaluation instead.',
      });
      return;
    }

    const { taskType, promptText, essay } = req.body ?? {};
    if (typeof essay !== 'string' || essay.trim().length < 25) {
      res.status(400).json({ error: 'Please write at least 25 characters before requesting review.' });
      return;
    }

    const safeEssay = essay.trim().slice(0, 6000);
    const safePrompt = typeof promptText === 'string' ? promptText.slice(0, 800) : '';
    const safeTask = typeof taskType === 'string' ? taskType.slice(0, 32) : 'Task 2';

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a Senior IELTS Writing Examiner. Evaluate academic writing strictly using official IELTS bands (0.0 to 9.0 in 0.5 steps) across Task Achievement/Response, Coherence & Cohesion, Lexical Resource, and Grammatical Range & Accuracy. Provide concrete strengths, priority fixes, and a Band 8.5 rewritten excerpt.',
        input: `IELTS Academic Writing ${safeTask}\nPrompt: ${safePrompt}\nCandidate Essay:\n"""${safeEssay}"""`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallBand: { type: 'number' },
              taskResponse: { type: 'number' },
              coherenceCohesion: { type: 'number' },
              lexicalResource: { type: 'number' },
              grammaticalRange: { type: 'number' },
              strengths: { type: 'array', items: { type: 'string' } },
              improvements: { type: 'array', items: { type: 'string' } },
              upgradedExcerpt: { type: 'string' },
            },
            required: [
              'overallBand',
              'taskResponse',
              'coherenceCohesion',
              'lexicalResource',
              'grammaticalRange',
              'strengths',
              'improvements',
              'upgradedExcerpt',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Empty response from AI examiner.' });
        return;
      }
      res.json(JSON.parse(raw));
    } catch (err) {
      const details = getApiErrorDetails(err);
      res.status(details.status).json({ error: details.message });
    }
  });

  // Stateless optional online AI Study Coach plan
  app.post('/api/ielts/coaching-plan', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online AI coach is not configured. Offline diagnosis is active.',
      });
      return;
    }

    const { targetBand, projectedBands, weaknesses, strengths } = req.body ?? {};
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an expert IELTS Academic coach. Given a student’s current projected sub-bands, target band, strengths, and weaknesses, return a focused 3-step weekly improvement sprint with exact daily drills and time budgets.',
        input: JSON.stringify({
          targetBand: Number(targetBand) || 7.5,
          projectedBands: projectedBands || {},
          strengths: Array.isArray(strengths) ? strengths.slice(0, 4) : [],
          weaknesses: Array.isArray(weaknesses) ? weaknesses.slice(0, 4) : [],
        }),
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              weeklyFocus: { type: 'string' },
              actionSteps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    skill: { type: 'string' },
                    routine: { type: 'string' },
                    expectedGain: { type: 'string' },
                  },
                  required: ['title', 'skill', 'routine', 'expectedGain'],
                },
              },
            },
            required: ['headline', 'weeklyFocus', 'actionSteps'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Empty response from AI coach.' });
        return;
      }
      res.json(JSON.parse(raw));
    } catch (err) {
      const details = getApiErrorDetails(err);
      res.status(details.status).json({ error: details.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BandQuest server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
