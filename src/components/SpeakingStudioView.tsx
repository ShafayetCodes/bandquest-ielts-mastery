import { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Square,
  Volume2,
  Clock,
  Sparkles,
  CheckCircle2,
  RotateCcw,
  BookOpen,
} from 'lucide-react';
import { SPEAKING_PROMPTS } from '../data/ieltsMocksAndSpeaking';
import type {
  SpeakingEvaluation,
  SpeakingPrompt,
  SpeakingSessionRecord,
} from '../types/ielts';
import {
  evaluateSpeakingOffline,
  getTodayIsoDate,
  roundIeltsBand,
} from '../utils/ieltsScoring';
import { playSpokenScript, stopSpeakingAudio } from '../services/speechAudioService';

interface SpeakingStudioViewProps {
  sessions: SpeakingSessionRecord[];
  initialPromptId?: string | null;
  onSaveSession: (session: SpeakingSessionRecord) => void;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => BrowserSpeechRecognition) : null;
}

export function SpeakingStudioView({
  sessions,
  initialPromptId,
  onSaveSession,
}: SpeakingStudioViewProps) {
  const defaultPrompt =
    SPEAKING_PROMPTS.find((p) => p.id === initialPromptId) ??
    SPEAKING_PROMPTS.find((p) => p.part === 'Part 2') ??
    SPEAKING_PROMPTS[0];

  const [partFilter, setPartFilter] = useState<'Part 1' | 'Part 2' | 'Part 3'>(defaultPrompt.part);
  const [selectedPrompt, setSelectedPrompt] = useState<SpeakingPrompt>(defaultPrompt);

  const [prepNotes, setPrepNotes] = useState('');
  const [prepTimerActive, setPrepTimerActive] = useState(false);
  const [prepSecondsLeft, setPrepSecondsLeft] = useState(defaultPrompt.prepSeconds);

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSpeakSec, setElapsedSpeakSec] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [isExaminerSpeaking, setIsExaminerSpeaking] = useState(false);

  const [evaluation, setEvaluation] = useState<SpeakingEvaluation | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showModelAnswer, setShowModelAnswer] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const filteredPrompts = SPEAKING_PROMPTS.filter((p) => p.part === partFilter);

  useEffect(() => {
    return () => {
      stopSpeakingAudio();
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!prepTimerActive) return;
    if (prepSecondsLeft <= 0) {
      setPrepTimerActive(false);
      return;
    }
    const id = window.setInterval(() => {
      setPrepSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [prepTimerActive, prepSecondsLeft]);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setElapsedSpeakSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const handleSelectPrompt = (prompt: SpeakingPrompt) => {
    stopSpeakingAudio();
    recognitionRef.current?.stop();
    setSelectedPrompt(prompt);
    setPartFilter(prompt.part);
    setPrepNotes('');
    setPrepTimerActive(false);
    setPrepSecondsLeft(prompt.prepSeconds);
    setIsRecording(false);
    setElapsedSpeakSec(0);
    setTranscript('');
    setInterimText('');
    setMicNotice(null);
    setEvaluation(null);
    setAiError(null);
    setShowModelAnswer(false);
  };

  const handleHearExaminer = () => {
    if (isExaminerSpeaking) {
      stopSpeakingAudio();
      setIsExaminerSpeaking(false);
      return;
    }
    const spoken = selectedPrompt.cueBullets
      ? `${selectedPrompt.question}. You should say: ${selectedPrompt.cueBullets.join(', ')}.`
      : selectedPrompt.question;

    playSpokenScript(spoken, {
      rate: 0.96,
      onStart: () => setIsExaminerSpeaking(true),
      onEnd: () => setIsExaminerSpeaking(false),
      onError: () => setIsExaminerSpeaking(false),
    });
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      setInterimText('');
      return;
    }

    setPrepTimerActive(false);
    setMicNotice(null);
    setEvaluation(null);
    setAiError(null);

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setIsRecording(true);
      setMicNotice(
        'Live voice transcription is unavailable in this browser—your timer is running and you can type or paste your spoken response below.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        let finalStr = '';
        let interimStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const r = event.results[i];
          if (r.isFinal) finalStr += `${r[0].transcript} `;
          else interimStr += r[0].transcript;
        }
        if (finalStr.trim()) {
          setTranscript((prev) => `${prev ? `${prev.trim()} ` : ''}${finalStr.trim()}`);
        }
        setInterimText(interimStr);
      };
      rec.onerror = () => {
        setMicNotice('Microphone access blocked or unavailable—you can type or edit your transcript directly below.');
      };
      rec.onend = () => {
        setIsRecording(false);
        setInterimText('');
      };
      recognitionRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setIsRecording(true);
      setMicNotice('Timer started—type or dictate your spoken response in the transcript editor below.');
    }
  };

  const handleEvaluateOffline = () => {
    const clean = transcript.trim();
    if (clean.length < 15) {
      setAiError('Please record or enter at least 15 characters of your spoken response first.');
      return;
    }
    setAiError(null);
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }

    const duration = Math.max(15, elapsedSpeakSec || Math.round((clean.split(/\s+/).length / 125) * 60));
    const evalResult = evaluateSpeakingOffline(
      clean,
      duration,
      selectedPrompt.targetKeywords,
      selectedPrompt.modelBand85,
      selectedPrompt.followUpQuestion
    );
    setEvaluation(evalResult);

    onSaveSession({
      id: `sp-${Date.now()}`,
      promptId: selectedPrompt.id,
      part: selectedPrompt.part,
      topic: selectedPrompt.topic,
      dateIso: getTodayIsoDate(),
      transcript: clean,
      durationSec: duration,
      evaluation: evalResult,
    });
  };

  const handleAiDeepReview = async () => {
    const clean = transcript.trim();
    if (clean.length < 15) {
      setAiError('Please record or enter at least 15 characters before requesting AI Examiner review.');
      return;
    }
    if (!navigator.onLine) {
      setAiError('You are currently offline. Use "Score Instantly (Offline)" for immediate Band feedback.');
      return;
    }

    setAiLoading(true);
    setAiError(null);
    const duration = Math.max(15, elapsedSpeakSec || Math.round((clean.split(/\s+/).length / 125) * 60));
    const baseMetrics = evaluateSpeakingOffline(
      clean,
      duration,
      selectedPrompt.targetKeywords,
      selectedPrompt.modelBand85,
      selectedPrompt.followUpQuestion
    );

    try {
      const resp = await fetch('/api/ielts/evaluate-speaking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          part: selectedPrompt.part,
          topic: selectedPrompt.topic,
          promptText: selectedPrompt.question,
          transcript: clean,
          durationSec: duration,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiError(data?.error || 'AI Examiner is currently unavailable. Try instant offline scoring.');
        return;
      }

      const aiEval: SpeakingEvaluation = {
        ...baseMetrics,
        overallBand: roundIeltsBand(Number(data.overallBand) || baseMetrics.overallBand),
        fluencyCoherence: roundIeltsBand(Number(data.fluencyCoherence) || baseMetrics.fluencyCoherence),
        lexicalResource: roundIeltsBand(Number(data.lexicalResource) || baseMetrics.lexicalResource),
        grammaticalRange: roundIeltsBand(Number(data.grammaticalRange) || baseMetrics.grammaticalRange),
        pronunciationDelivery: roundIeltsBand(Number(data.pronunciationDelivery) || baseMetrics.pronunciationDelivery),
        strengths: Array.isArray(data.strengths) ? data.strengths : baseMetrics.strengths,
        improvements: Array.isArray(data.improvements) ? data.improvements : baseMetrics.improvements,
        upgradedSample: String(data.upgradedSample || selectedPrompt.modelBand85),
        examinerFollowUp: String(data.examinerFollowUp || selectedPrompt.followUpQuestion),
        source: 'ai',
      };

      setEvaluation(aiEval);
      onSaveSession({
        id: `sp-ai-${Date.now()}`,
        promptId: selectedPrompt.id,
        part: selectedPrompt.part,
        topic: selectedPrompt.topic,
        dateIso: getTodayIsoDate(),
        transcript: clean,
        durationSec: duration,
        evaluation: aiEval,
      });
    } catch {
      setAiError('Could not connect to AI Examiner. Instant offline scoring is always ready.');
    } finally {
      setAiLoading(false);
    }
  };

  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-8">
      {/* Studio Hero Header */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-orange-700">Interactive IELTS Speaking Studio</p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Practice Parts 1, 2 & 3 with instant band feedback
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                Listen to the examiner, rehearse timed Part 2 cue cards with live mic dictation or keyboard transcription, and get instant offline scoring across all 4 official IELTS Speaking criteria.
              </p>
            </div>

            {/* Part 1 / 2 / 3 Segmented Selector */}
            <div
              role="tablist"
              aria-label="Select IELTS Speaking part"
              className="inline-flex self-start items-center gap-1 p-1 bg-slate-100 rounded-xl"
            >
              {(['Part 1', 'Part 2', 'Part 3'] as const).map((part) => {
                const active = partFilter === part;
                return (
                  <button
                    key={part}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setPartFilter(part);
                      const first = SPEAKING_PROMPTS.find((p) => p.part === part);
                      if (first) handleSelectPrompt(first);
                    }}
                    className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {part}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[180px] lg:min-h-full bg-amber-50">
            {!sceneFailed ? (
              <img
                src="/src/assets/images/speaking_studio_scene_1798713422478.jpg"
                alt="Sunlit IELTS speaking practice studio desk with microphone"
                referrerPolicy="no-referrer"
                onError={() => setSceneFailed(true)}
                className="w-full h-full object-cover lg:h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-6">
                <Mic className="w-12 h-12 text-orange-600" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Topic Selector Row */}
      <div className="flex flex-wrap items-center gap-2">
        {filteredPrompts.map((p) => {
          const active = selectedPrompt.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPrompt(p)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors border ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {p.topic}
            </button>
          );
        })}
      </div>

      {/* Main Two-Zone Practice Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Examiner Prompt + Cue Card + Prep */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">
              {selectedPrompt.part} · {selectedPrompt.topic} · Target {selectedPrompt.speakSeconds}s
            </p>
            <h2 className="text-lg font-extrabold text-slate-900 leading-snug">
              {selectedPrompt.question}
            </h2>
          </div>

          {selectedPrompt.cueBullets && (
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <p className="text-xs font-bold text-amber-900">Cue Card — You should say:</p>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-800">
                {selectedPrompt.cueBullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleHearExaminer}
              className="tactile-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold border-b-4 border-sky-800 whitespace-nowrap"
            >
              {isExaminerSpeaking ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                  <span>Stop Examiner</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hear Examiner</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (prepTimerActive) {
                  setPrepTimerActive(false);
                } else {
                  setPrepSecondsLeft(selectedPrompt.prepSeconds);
                  setPrepTimerActive(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 font-mono tabular-nums"
            >
              <Clock className="w-3.5 h-3.5 text-orange-600" aria-hidden="true" />
              <span>
                {prepTimerActive ? `Prep: ${prepSecondsLeft}s` : `Start ${selectedPrompt.prepSeconds}s Prep`}
              </span>
            </button>
          </div>

          {/* Part 2 Bullet Prep Notes */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label htmlFor="speaking-prep-notes" className="block text-xs font-semibold text-slate-600">
              Cue-Card Scratchpad (keywords only)
            </label>
            <textarea
              id="speaking-prep-notes"
              rows={3}
              value={prepNotes}
              onChange={(e) => setPrepNotes(e.target.value)}
              placeholder="Jot 4–6 anchor keywords before you begin speaking..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="text-xs text-slate-500">
            <span className="font-semibold text-slate-700">Target Lexis: </span>
            {selectedPrompt.targetKeywords.join(' · ')}
          </div>
        </section>

        {/* Right: Live Mic / Transcript + Instant Evaluation */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleRecording}
                className={`tactile-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold border-b-4 whitespace-nowrap ${
                  isRecording
                    ? 'bg-rose-600 hover:bg-rose-500 border-rose-800'
                    : 'bg-orange-500 hover:bg-orange-400 border-orange-700'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-4 h-4 fill-white" aria-hidden="true" />
                    <span>Stop Recording</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" aria-hidden="true" />
                    <span>Start Speaking</span>
                  </>
                )}
              </button>
              <span className="font-mono text-sm font-bold text-slate-800 tabular-nums">
                {String(Math.floor(elapsedSpeakSec / 60)).padStart(2, '0')}:
                {String(elapsedSpeakSec % 60).padStart(2, '0')} / {selectedPrompt.speakSeconds}s
              </span>
            </div>

            {transcript.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTranscript('');
                  setElapsedSpeakSec(0);
                  setEvaluation(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>

          {micNotice && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              {micNotice}
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="speaking-transcript-box" className="block text-xs font-semibold text-slate-600">
              Live Transcript (dictate via microphone or type/edit directly)
            </label>
            <textarea
              id="speaking-transcript-box"
              rows={6}
              value={interimText ? `${transcript} ${interimText}`.trim() : transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Press Start Speaking to dictate with your microphone, or type your response here to score fluency, pacing, connectors, and lexical range..."
              className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm sm:text-[15px] text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
              <span>{wordCount} words</span>
              <span>Recommended: {selectedPrompt.part === 'Part 2' ? '110–220' : '45–90'} words</span>
            </div>
          </div>

          {aiError && (
            <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {aiError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleEvaluateOffline}
              className="tactile-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold border-b-4 border-emerald-800 whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Score Instantly (Offline)</span>
            </button>

            <button
              type="button"
              disabled={aiLoading}
              onClick={handleAiDeepReview}
              className="tactile-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 border border-slate-300 border-b-2 text-xs font-bold whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              <span>{aiLoading ? 'Analyzing with AI...' : 'Optional AI Examiner Review'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowModelAnswer((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-4 ml-auto"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showModelAnswer ? 'Hide Band 8.5 Model' : 'View Band 8.5 Model'}</span>
            </button>
          </div>

          {showModelAnswer && (
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
              <p className="text-xs font-bold text-emerald-900">Band 8.5 Reference Model</p>
              <p className="text-sm text-slate-800 leading-relaxed">{selectedPrompt.modelBand85}</p>
            </div>
          )}

          {/* Evaluation Result Report */}
          {evaluation && (
            <div
              data-testid="speaking-evaluation-report"
              className="pt-5 border-t border-slate-200 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-700">
                    {evaluation.source === 'ai' ? 'AI IELTS Examiner Report' : 'Instant Offline Examiner Report'}
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                    Estimated Band {evaluation.overallBand.toFixed(1)}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
                  <span>{evaluation.wordsPerMinute} WPM</span>
                  <span aria-hidden="true">·</span>
                  <span>{evaluation.fillerCount} fillers</span>
                  <span aria-hidden="true">·</span>
                  <span>{Math.round(evaluation.lexicalDiversity * 100)}% lexical variety</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {[
                  { label: 'Fluency & Coherence', val: evaluation.fluencyCoherence },
                  { label: 'Lexical Resource', val: evaluation.lexicalResource },
                  { label: 'Grammar Range', val: evaluation.grammaticalRange },
                  { label: 'Pronunciation', val: evaluation.pronunciationDelivery },
                ].map((c) => (
                  <div key={c.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-slate-500">{c.label}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-900 font-mono tabular-nums">
                      {c.val.toFixed(1)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-emerald-800">Strengths</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {evaluation.strengths.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-orange-800">Suggestions to Improve</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {evaluation.improvements.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-800">Upgraded Band 8.5 Phrasing</p>
                <p className="text-sm text-slate-700 leading-relaxed">{evaluation.upgradedSample}</p>
                <p className="text-xs text-slate-600 pt-2 border-t border-slate-200">
                  <span className="font-bold text-slate-800">Examiner Follow-up: </span>
                  {evaluation.examinerFollowUp}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Recent Speaking Sessions */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Speaking Practice Log</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">{sessions.length} turns saved</span>
        </div>
        <div className="divide-y divide-slate-100">
          {sessions.slice(0, 6).map((s) => (
            <div key={s.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs text-slate-500 font-medium">
                  {s.part} · {s.dateIso} · {s.evaluation.wordsPerMinute} WPM
                </p>
                <p className="text-sm font-bold text-slate-900">{s.topic}</p>
                <p className="text-xs text-slate-600 truncate max-w-xl">“{s.transcript}”</p>
              </div>
              <span className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums shrink-0">
                Band {s.evaluation.overallBand.toFixed(1)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
