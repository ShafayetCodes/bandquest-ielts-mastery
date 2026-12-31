import { Capacitor } from '@capacitor/core';
import { useState, useEffect } from 'react';
import {
  Clock,
  Play,
  Volume2,
  Square,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowLeft,
  Award,
} from 'lucide-react';
import { IELTS_MOCK_TESTS } from '../data/ieltsMocksAndSpeaking';
import type {
  IeltsMockTest,
  IeltsSkill,
  MockAttemptRecord,
  WritingEvaluation,
  SpeakingEvaluation,
} from '../types/ielts';
import {
  accuracyToBand,
  evaluateSpeakingOffline,
  evaluateWritingOffline,
  getTodayIsoDate,
  roundIeltsBand,
} from '../utils/ieltsScoring';
import { playSpokenScript, stopSpeakingAudio } from '../services/speechAudioService';

interface MockTestsViewProps {
  mockAttempts: MockAttemptRecord[];
  onRecordMockAttempt: (
    attempt: MockAttemptRecord,
    subSkillDeltas: Record<string, { skill: IeltsSkill; correct: number; total: number }>
  ) => void;
}

interface CompletedReportState {
  mock: IeltsMockTest;
  attempt: MockAttemptRecord;
  answers: Record<string, string>;
  writingEval?: WritingEvaluation;
  speakingEval?: SpeakingEvaluation;
}

export function MockTestsView({ mockAttempts, onRecordMockAttempt }: MockTestsViewProps) {
  const [activeMock, setActiveMock] = useState<IeltsMockTest | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [report, setReport] = useState<CompletedReportState | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [deadline, setDeadline] = useState(0);

  useEffect(() => {
    return () => stopSpeakingAudio();
  }, []);

  useEffect(() => {
    if (!activeMock || report) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [activeMock, report, deadline]);

  useEffect(() => {
    stopSpeakingAudio();
    setIsPlayingAudio(false);
    setShowScript(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeMock, currentIdx, report?.attempt.id]);

  const startMock = (mock: IeltsMockTest) => {
    stopSpeakingAudio();
    setActiveMock(mock);
    setCurrentIdx(0);
    setAnswers({});
    setSecondsLeft(mock.durationMinutes * 60);
    setDeadline(Date.now() + mock.durationMinutes * 60_000);
    setShowScript(false);
    setReport(null);
    setAiError(null);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const hasAnswer = Object.values(answers).some((answer) => answer.trim());
  const handleSubmitMock = () => {
    if (!activeMock || report || !hasAnswer) return;
    stopSpeakingAudio();
    setIsPlayingAudio(false);

    const skillScores: Record<IeltsSkill, number[]> = {
      listening: [],
      reading: [],
      writing: [],
      speaking: [],
    };
    const subSkillDeltas: Record<string, { skill: IeltsSkill; correct: number; total: number }> = {};
    const subSkillScores: Record<string, number> = {};

    let objectiveCorrect = 0;
    let objectiveTotal = 0;
    let writingEval: WritingEvaluation | undefined;
    let speakingEval: SpeakingEvaluation | undefined;

    for (const q of activeMock.questions) {
      const userAns = (answers[q.id] || '').trim();

      if (!subSkillDeltas[q.subSkill]) {
        subSkillDeltas[q.subSkill] = { skill: q.skill, correct: 0, total: 0 };
      }

      if (q.isWritingTask) {
        const evalRes = evaluateWritingOffline(
          userAns,
          q.minWords ?? 90,
          q.keywords ?? [],
          'While high-density housing addresses urgent urban affordability, eliminating neighborhood parks is short-sighted. Accessible green corridors measurably reduce heat-island temperatures and safeguard mental health; consequently, sustainable cities must integrate vertical housing alongside protected public parkland.'
        );
        writingEval = evalRes;
        skillScores.writing.push(evalRes.overallBand);
        const passed = evalRes.overallBand >= 6.5 ? 1 : 0;
        subSkillDeltas[q.subSkill].correct += passed;
        subSkillDeltas[q.subSkill].total += 1;
        subSkillScores[q.subSkill] = Math.round((evalRes.overallBand / 9) * 100);
      } else if (q.isSpeakingTask) {
        const evalRes = evaluateSpeakingOffline(
          userAns,
          55,
          q.keywords ?? [],
          'One practical skill I taught myself outside school was repairing vintage bicycles. Initially, adjusting gear derailleurs felt intimidating, yet consistent weekend practice turned it into a genuinely rewarding hobby that saves money and keeps me active.',
          'Why do adults sometimes hesitate to learn new hands-on skills?'
        );
        speakingEval = evalRes;
        skillScores.speaking.push(evalRes.overallBand);
        const passed = evalRes.overallBand >= 6.5 ? 1 : 0;
        subSkillDeltas[q.subSkill].correct += passed;
        subSkillDeltas[q.subSkill].total += 1;
        subSkillScores[q.subSkill] = Math.round((evalRes.overallBand / 9) * 100);
      } else {
        objectiveTotal += 1;
        const isRight = userAns === q.correctAnswer;
        if (isRight) objectiveCorrect += 1;
        const pct = isRight ? 100 : 35;
        skillScores[q.skill].push(accuracyToBand(pct));
        subSkillDeltas[q.subSkill].correct += isRight ? 1 : 0;
        subSkillDeltas[q.subSkill].total += 1;
      }
    }

    const sectionBands: Partial<Record<IeltsSkill, number>> = {};
    const bandValues: number[] = [];

    (['listening', 'reading', 'writing', 'speaking'] as IeltsSkill[]).forEach((sk) => {
      const list = skillScores[sk];
      if (list.length > 0) {
        const avg = list.reduce((a, b) => a + b, 0) / list.length;
        const rounded = roundIeltsBand(avg);
        sectionBands[sk] = rounded;
        bandValues.push(rounded);
      }
    });

    const overallBand =
      bandValues.length > 0 ? roundIeltsBand(bandValues.reduce((a, b) => a + b, 0) / bandValues.length) : 5.5;

    const accuracyPercent =
      objectiveTotal > 0
        ? Math.round((objectiveCorrect / objectiveTotal) * 100)
        : Math.round((overallBand / 9) * 100);

    const attempt: MockAttemptRecord = {
      id: `mock-${Date.now()}`,
      mockId: activeMock.id,
      title: activeMock.title,
      mode: activeMock.mode,
      dateIso: getTodayIsoDate(),
      overallBand,
      sectionBands,
      accuracyPercent,
      subSkillScores,
      notes:
        overallBand >= 7.5
          ? 'Review your answers and try a different section.'
          : 'Check the explanations below for any questions you missed.',
    };

    onRecordMockAttempt(attempt, subSkillDeltas);
    setReport({
      mock: activeMock,
      attempt,
      answers,
      writingEval,
      speakingEval,
    });
  };

  useEffect(() => {
    if (!activeMock || report || secondsLeft > 0) return;
    if (hasAnswer) handleSubmitMock();
    else {
      setActiveMock(null);
      setAiError('Time is up. You didn’t answer any questions, so no result was saved.');
    }
  }, [secondsLeft, activeMock, report, hasAnswer]);

  const handleRunAiWritingReview = async () => {
    if (!report) return;
    const writingQ = report.mock.questions.find((q) => q.isWritingTask);
    if (!writingQ) return;
    const essay = (report.answers[writingQ.id] || '').trim();
    if (essay.length < 25) {
      setAiError('Write at least 25 characters in the essay box before requesting AI Examiner review.');
      return;
    }
    if (!navigator.onLine) {
      setAiError(
        'You are currently offline. Your instant offline IELTS rubric score is already shown above.'
      );
      return;
    }

    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/ielts/evaluate-writing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'Task 2',
          promptText: writingQ.prompt,
          essay,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiError(data?.error || 'Could not reach AI examiner right now.');
        return;
      }
      setReport((prev) =>
        prev
          ? {
              ...prev,
              writingEval: {
                overallBand: roundIeltsBand(Number(data.overallBand) || 6.5),
                taskResponse: roundIeltsBand(Number(data.taskResponse) || 6.5),
                coherenceCohesion: roundIeltsBand(Number(data.coherenceCohesion) || 6.5),
                lexicalResource: roundIeltsBand(Number(data.lexicalResource) || 6.5),
                grammaticalRange: roundIeltsBand(Number(data.grammaticalRange) || 6.5),
                wordCount: essay.split(/\s+/).filter(Boolean).length,
                strengths: Array.isArray(data.strengths) ? data.strengths : [],
                improvements: Array.isArray(data.improvements) ? data.improvements : [],
                upgradedExcerpt: String(data.upgradedExcerpt || ''),
                source: 'ai',
              },
            }
          : prev
      );
    } catch {
      setAiError('Network error reaching AI examiner. Your offline rubric score remains saved.');
    } finally {
      setAiLoading(false);
    }
  };

  // Report Screen
  if (report) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveMock(null);
              setReport(null);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to tests</span>
          </button>
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-700">Practice results</p>
              <h1 className="text-2xl font-extrabold text-slate-900">{report.mock.title}</h1>
              <p className="text-sm text-slate-600">
                Completed {report.attempt.dateIso} · Estimated scores for practice only
              </p>
            </div>
            <div className="px-6 py-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center shrink-0">
              <p className="text-xs font-semibold text-emerald-800">Estimated Band</p>
              <p
                data-testid="mock-result-band"
                className="text-3xl font-extrabold text-emerald-900 font-mono tabular-nums"
              >
                {report.attempt.overallBand.toFixed(1)}
              </p>
            </div>
          </div>

          {/* Section Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Object.entries(report.attempt.sectionBands).map(([skill, band]) => (
              <div key={skill} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-medium text-slate-500 capitalize">{skill}</p>
                <p className="mt-1 text-xl font-extrabold text-slate-900 font-mono tabular-nums">
                  Band {Number(band).toFixed(1)}
                </p>
              </div>
            ))}
          </div>

          {/* Writing Evaluation Panel if present */}
          {report.writingEval && (
            <div className="p-5 rounded-2xl bg-indigo-50/50 border border-indigo-200/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Writing Task 2 Rubric (
                    {report.writingEval.source === 'ai' ? 'AI Examiner Review' : 'Instant Offline Rubric'})
                  </h2>
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    {report.writingEval.wordCount} words · Overall Band{' '}
                    {report.writingEval.overallBand.toFixed(1)}
                  </p>
                </div>
                {report.writingEval.source === 'offline' && !Capacitor.isNativePlatform() && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleRunAiWritingReview}
                    className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold border-b-2 border-indigo-800 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{aiLoading ? 'Reviewing Essay...' : 'Run Optional AI Deep Review'}</span>
                  </button>
                )}
              </div>

              {aiError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2"
                >
                  {aiError}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <p className="text-slate-500">Task Response</p>
                  <p className="font-mono font-bold text-slate-900 text-base tabular-nums">
                    {report.writingEval.taskResponse.toFixed(1)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <p className="text-slate-500">Coherence</p>
                  <p className="font-mono font-bold text-slate-900 text-base tabular-nums">
                    {report.writingEval.coherenceCohesion.toFixed(1)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <p className="text-slate-500">Lexical</p>
                  <p className="font-mono font-bold text-slate-900 text-base tabular-nums">
                    {report.writingEval.lexicalResource.toFixed(1)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <p className="text-slate-500">Grammar</p>
                  <p className="font-mono font-bold text-slate-900 text-base tabular-nums">
                    {report.writingEval.grammaticalRange.toFixed(1)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-emerald-800">What worked well</p>
                  <ul className="space-y-1 text-slate-700 list-disc pl-4">
                    {report.writingEval.strengths.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-orange-800">Priority upgrades</p>
                  <ul className="space-y-1 text-slate-700 list-disc pl-4">
                    {report.writingEval.improvements.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Question-by-Question Review */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">Question Review</h2>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
              {report.mock.questions.map((q, i) => {
                const userVal = report.answers[q.id] || '(No response)';
                const isObjective = !q.isWritingTask && !q.isSpeakingTask;
                const correct = isObjective && userVal === q.correctAnswer;
                return (
                  <div key={q.id} className="p-4 sm:p-5 bg-white space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-bold text-slate-900">
                        {i + 1}. {q.prompt}
                      </p>
                      {isObjective && (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                            correct ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {correct ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              Correct
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-4 h-4" aria-hidden="true" />
                              Missed
                            </>
                          )}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      Your answer:{' '}
                      <span className="font-semibold text-slate-800">{userVal.slice(0, 180)}</span>
                      {isObjective && !correct && q.correctAnswer && (
                        <>
                          {' · '}Correct answer:{' '}
                          <span className="font-semibold text-emerald-700">{q.correctAnswer}</span>
                        </>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">{q.explanation}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Active Timed Mock Runner
  if (activeMock) {
    const q = activeMock.questions[currentIdx];
    const currentAns = answers[q.id] || '';
    const wordCount = currentAns.trim() ? currentAns.trim().split(/\s+/).length : 0;

    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                stopSpeakingAudio();
                setActiveMock(null);
              }}
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-600"
              aria-label="Exit mock test"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900">{activeMock.title}</h1>
              <p className="text-xs text-slate-500 capitalize">
                Question {currentIdx + 1} of {activeMock.questions.length} · {q.skill} · {q.subSkill}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 font-mono text-sm font-bold tabular-nums">
              <Clock className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>{formatTimer(secondsLeft)}</span>
            </div>
            <button
              type="button"
              onClick={handleSubmitMock}
              disabled={!hasAnswer}
              className="tactile-btn px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold border-b-4 border-emerald-800 whitespace-nowrap"
            >
              Submit test
            </button>
          </div>
        </div>

        {/* Question Navigator */}
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Mock question navigator"
        >
          {activeMock.questions.map((item, idx) => {
            const answered = Boolean((answers[item.id] || '').trim());
            const active = idx === currentIdx;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  stopSpeakingAudio();
                  setIsPlayingAudio(false);
                  setShowScript(false);
                  setCurrentIdx(idx);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : answered
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                Q{idx + 1} · {item.skill[0].toUpperCase()}
              </button>
            );
          })}
        </div>

        {/* Question Workspace */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">{q.prompt}</h2>

          {q.audioScript && (
            <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (isPlayingAudio) {
                      stopSpeakingAudio();
                      setIsPlayingAudio(false);
                    } else {
                      playSpokenScript(q.audioScript!, {
                        onStart: () => setIsPlayingAudio(true),
                        onEnd: () => setIsPlayingAudio(false),
                        onError: () => {
                          setIsPlayingAudio(false);
                          setShowScript(true);
                        },
                      });
                    }
                  }}
                  className="tactile-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold border-b-4 border-sky-800"
                >
                  {isPlayingAudio ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                      <span>Stop Clip</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Play Listening Track</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowScript((v) => !v)}
                  className="text-xs font-semibold text-sky-800 underline underline-offset-4"
                >
                  {showScript ? 'Hide transcript' : 'Read transcript'}
                </button>
              </div>
              {showScript && (
                <p className="text-sm text-slate-700 leading-relaxed bg-white p-3.5 rounded-xl border border-sky-200/80">
                  “{q.audioScript}”
                </p>
              )}
            </div>
          )}

          {q.passage && (
            <article className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-sm sm:text-[15px] text-slate-800 leading-relaxed whitespace-pre-line max-h-72 overflow-y-auto">
              {q.passage}
            </article>
          )}

          {q.options && (
            <div className="space-y-2.5">
              {q.options.map((opt) => {
                const chosen = currentAns === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                    className={`tactile-btn w-full text-left px-4 py-3.5 rounded-xl border-2 border-b-4 text-sm font-medium transition-colors ${
                      chosen
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {q.isWritingTask && (
            <div className="space-y-2">
              <label htmlFor={`mock-essay-${q.id}`} className="block text-xs font-semibold text-slate-600">
                Academic Essay Response (target {q.minWords ?? 90}+ words)
              </label>
              <textarea
                id={`mock-essay-${q.id}`}
                rows={8}
                value={currentAns}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Write your introduction, body paragraphs, and concise conclusion here..."
                className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm sm:text-[15px] text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500">
                <span>Word count: {wordCount}</span>
                <span>Target: {q.minWords ?? 90}+ words</span>
              </div>
            </div>
          )}

          {q.isSpeakingTask && (
            <div className="space-y-3">
              {q.cueBullets && (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                  <p className="text-xs font-bold text-amber-900">Cue Card — You should say:</p>
                  <ul className="list-disc pl-5 text-sm text-slate-800 space-y-1">
                    {q.cueBullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}
              <label htmlFor={`mock-speaking-${q.id}`} className="block text-xs font-semibold text-slate-600">
                Spoken / Transcribed Response
              </label>
              <textarea
                id={`mock-speaking-${q.id}`}
                rows={5}
                value={currentAns}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Speak aloud and transcribe your Part 2 long turn here (aim for 70–150 words covering all 4 bullets)..."
                className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <p className="text-xs font-mono tabular-nums text-slate-500">Word count: {wordCount}</p>
            </div>
          )}

          <div className="flex items-center flex-wrap gap-3 justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            {currentIdx + 1 < activeMock.questions.length ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="tactile-btn px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmitMock}
                disabled={!hasAnswer}
                className="tactile-btn px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border-b-4 border-emerald-800"
              >
                Finish test
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // Mock Test Catalog Hub
  return (
    <div className="space-y-8">
      <section className="practice-intro exams">
        <div>
          <p className="eyebrow">IELTS Academic</p>
          <h1>Timed mock tests</h1>
          <p>
            Try all four skills or focus on one. Get an estimated band and review your answers when the timer
            ends.
          </p>
        </div>
        <Award aria-hidden="true" />
      </section>
      {aiError && (
        <p role="status" className="text-slate-700">
          {aiError}
        </p>
      )}

      {/* Mock Catalog Grid */}
      <div className="mock-list grid grid-cols-1 sm:grid-cols-2 gap-5">
        {IELTS_MOCK_TESTS.map((mock) => (
          <article
            key={mock.id}
            data-skill={mock.mode}
            className="surface flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                <span className="font-semibold text-slate-700 capitalize">
                  {mock.mode === 'full' ? 'All 4 Skills' : mock.mode}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{mock.durationMinutes} min</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {mock.questionCount} {mock.questionCount === 1 ? 'task' : 'tasks'}
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">{mock.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{mock.subtitle}</p>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500">{mock.difficultyLabel}</span>
              <button
                type="button"
                onClick={() => startMock(mock)}
                className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border-b-4 border-emerald-800 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                <span>Start test</span>
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Recent Mock History Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recent tests</h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {mockAttempts.length} recorded
          </span>
        </div>
        {mockAttempts.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">Your completed tests will appear here.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Exam</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Overall Band</th>
                  <th className="px-4 py-3">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mockAttempts.slice(0, 8).map((attempt) => (
                  <tr key={attempt.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-semibold text-slate-900">{attempt.title}</td>
                    <td className="px-4 py-3.5 text-slate-600 font-mono text-xs tabular-nums">
                      {attempt.dateIso}
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-emerald-700 tabular-nums">
                      Band {attempt.overallBand.toFixed(1)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 font-mono tabular-nums">
                      {attempt.accuracyPercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
