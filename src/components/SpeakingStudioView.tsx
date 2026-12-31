import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { useState, useEffect, useRef } from 'react';
import { Mic, Square, Volume2, Clock, Sparkles, CheckCircle2, RotateCcw, BookOpen } from 'lucide-react';
import { SPEAKING_PROMPTS } from '../data/ieltsMocksAndSpeaking';
import type { SpeakingEvaluation, SpeakingPrompt, SpeakingSessionRecord } from '../types/ielts';
import { evaluateSpeakingOffline, getTodayIsoDate, roundIeltsBand } from '../utils/ieltsScoring';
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
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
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

export function SpeakingStudioView({ sessions, initialPromptId, onSaveSession }: SpeakingStudioViewProps) {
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

  const nativeTurn = useRef(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const filteredPrompts = SPEAKING_PROMPTS.filter((p) => p.part === partFilter);

  useEffect(() => {
    return () => {
      stopSpeakingAudio();
      nativeTurn.current++;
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
    nativeTurn.current++;
    recognitionRef.current = null;
    setIsExaminerSpeaking(false);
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
      onError: () => {
        setIsExaminerSpeaking(false);
        setMicNotice('Audio is unavailable. Read the question above to continue.');
      },
    });
  };

  // Android WebView may have no Web Speech API. Use the system dictation
  // dialog and keep the transcript editable when a recogniser isn't available.
  const dictateOnDevice = async () => {
    const turn = ++nativeTurn.current;
    try {
      if (!(await SpeechRecognition.available()).available) throw new Error();
      const permission = await SpeechRecognition.requestPermissions();
      if (permission.speechRecognition !== 'granted') throw new Error();
      if (turn !== nativeTurn.current) return;
      setIsRecording(true);
      const result = await SpeechRecognition.start({ language: 'en-US', maxResults: 1, popup: true });
      const text = result.matches?.[0]?.trim();
      if (turn === nativeTurn.current && text)
        setTranscript((prev) => [prev.trim(), text].filter(Boolean).join(' '));
    } catch {
      if (turn === nativeTurn.current)
        setMicNotice('No speech captured. Try again or type your response below.');
    } finally {
      if (turn === nativeTurn.current) setIsRecording(false);
    }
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

    stopSpeakingAudio();
    setIsExaminerSpeaking(false);
    if (Capacitor.isNativePlatform()) {
      void dictateOnDevice();
      return;
    }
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
        if (recognitionRef.current !== rec) return;
        let finalStr = '';
        let interimStr = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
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
        if (recognitionRef.current !== rec) return;
        setMicNotice(
          'Microphone access blocked or unavailable—you can type or edit your transcript directly below.'
        );
      };
      rec.onend = () => {
        if (recognitionRef.current !== rec) return;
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
      setAiError('You are currently offline. Use "Check my answer" for immediate Band feedback.');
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
        pronunciationDelivery: roundIeltsBand(
          Number(data.pronunciationDelivery) || baseMetrics.pronunciationDelivery
        ),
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
      <section className="practice-intro studio">
        <div>
          <p className="eyebrow">IELTS Academic</p>
          <h1>Speaking studio</h1>
          <p>
            Choose a prompt, then speak or type your answer. Feedback uses the transcript and can’t assess
            pronunciation.
          </p>
        </div>
        <Mic aria-hidden="true" />
      </section>
      {/* Part 1 / 2 / 3 Segmented Selector */}
      <div
        role="group"
        aria-label="Select IELTS Speaking part"
        className="flex gap-1 p-1 bg-slate-200 rounded-2xl"
      >
        {(['Part 1', 'Part 2', 'Part 3'] as const).map((part) => {
          const active = partFilter === part;
          return (
            <button
              key={part}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (active) return;
                setPartFilter(part);
                const first = SPEAKING_PROMPTS.find((p) => p.part === part);
                if (first) handleSelectPrompt(first);
              }}
              className={`flex-1 min-h-11 px-3 py-2 text-sm font-bold rounded-xl transition-colors whitespace-nowrap ${
                active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {part}
            </button>
          );
        })}
      </div>

      {/* Topic Selector Row */}
      <div className="flex flex-wrap items-center gap-2">
        {filteredPrompts.map((p) => {
          const active = selectedPrompt.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (!active) handleSelectPrompt(p);
              }}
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
            <h2 className="text-lg font-extrabold text-slate-900 leading-snug">{selectedPrompt.question}</h2>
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
              Notes for your answer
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
            <span className="font-semibold text-slate-700">Useful words · </span>
            {selectedPrompt.targetKeywords.join(' · ')}
          </div>
        </section>

        {/* Right: Live Mic / Transcript + Instant Evaluation */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleToggleRecording}
                className={`tactile-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold border-b-4 whitespace-nowrap ${
                  isRecording
                    ? 'bg-rose-600 hover:bg-rose-500 border-rose-800'
                    : 'bg-orange-700 hover:bg-orange-800 border-orange-900'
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
              Your transcript
            </label>
            <textarea
              id="speaking-transcript-box"
              rows={6}
              value={interimText ? `${transcript} ${interimText}`.trim() : transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Type your answer here or use the microphone."
              className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm sm:text-[15px] text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
              <span>{wordCount} words</span>
              <span>Aim for {selectedPrompt.part === 'Part 2' ? '110–220' : '45–90'} words</span>
            </div>
          </div>

          {aiError && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
            >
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
              <span>Check my answer</span>
            </button>

            {!Capacitor.isNativePlatform() && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleAiDeepReview}
                className="tactile-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 border border-slate-300 border-b-2 text-xs font-bold whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                <span>{aiLoading ? 'Analyzing with AI...' : 'Get AI feedback online'}</span>
              </button>
            )}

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
                    {evaluation.source === 'ai' ? 'AI feedback' : 'Transcript feedback'}
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                    Estimated Band {evaluation.overallBand.toFixed(1)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-mono tabular-nums">
                  <span>{evaluation.wordsPerMinute} WPM</span>
                  <span aria-hidden="true">·</span>
                  <span>{evaluation.fillerCount} fillers</span>
                  <span aria-hidden="true">·</span>
                  <span>{Math.round(evaluation.lexicalDiversity * 100)}% lexical variety</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: 'Fluency & Coherence', val: evaluation.fluencyCoherence },
                  { label: 'Lexical Resource', val: evaluation.lexicalResource },
                  { label: 'Grammar Range', val: evaluation.grammaticalRange },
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
                <p className="text-xs font-bold text-slate-800">Example phrasing</p>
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
          <h2 className="text-base font-bold text-slate-900">Practice history</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">{sessions.length} turns saved</span>
        </div>
        <div className="divide-y divide-slate-100">
          {sessions.slice(0, 6).map((s) => (
            <div
              key={s.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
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
