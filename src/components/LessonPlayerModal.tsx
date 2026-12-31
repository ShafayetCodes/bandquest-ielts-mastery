import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Heart,
  Volume2,
  Square,
  CheckCircle2,
  AlertCircle,
  Flame,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import type { IeltsLesson } from '../types/ielts';
import { playSpokenScript, stopSpeakingAudio } from '../services/speechAudioService';
import { evaluateWritingOffline } from '../utils/ieltsScoring';

interface LessonPlayerModalProps {
  lesson: IeltsLesson;
  hearts: number;
  onLoseHeart: () => void;
  onComplete: (result: {
    lessonId: string;
    skill: IeltsLesson['skill'];
    subSkill: string;
    correctCount: number;
    totalCount: number;
    xpEarned: number;
  }) => void;
  onClose: () => void;
}

export function LessonPlayerModal({
  lesson,
  hearts,
  onLoseHeart,
  onComplete,
  onClose,
}: LessonPlayerModalProps) {
  const [index, setIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [builtWords, setBuiltWords] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchMistake, setMatchMistake] = useState<string | null>(null);
  const [writingDraft, setWritingDraft] = useState('');

  const [checked, setChecked] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [writingFeedbackNote, setWritingFeedbackNote] = useState<string | null>(null);

  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [showTranscript, setShowTranscript] = useState(false);
  const [finished, setFinished] = useState(false);

  const question = lesson.questions[index];

  // Deterministic shuffled right-hand column for matching exercises
  const shuffledRightPairs = useMemo(() => {
    if (!question?.matchingPairs) return [];
    const arr = [...question.matchingPairs];
    // Deterministic rotate/reverse so it's always non-trivial without random jitter on re-render
    return arr.length > 2 ? [arr[2], arr[0], arr[3] ?? arr[1], arr[1]].filter(Boolean) : arr.reverse();
  }, [question]);

  useEffect(() => {
    return () => stopSpeakingAudio();
  }, []);

  useEffect(() => {
    stopSpeakingAudio();
    setIsPlayingAudio(false);
    setSelectedOption('');
    setBuiltWords([]);
    setSelectedLeft(null);
    setMatchedIds([]);
    setMatchMistake(null);
    setWritingDraft('');
    setChecked(false);
    setIsCorrect(false);
    setWritingFeedbackNote(null);
    setShowTranscript(false);
  }, [index, lesson.id]);

  const progressPct = Math.round(((index + (checked ? 1 : 0)) / lesson.questions.length) * 100);

  const canCheck = (() => {
    if (!question) return false;
    if (question.format === 'mcq' || question.format === 'tfng' || question.format === 'listening_mcq') {
      return selectedOption.length > 0;
    }
    if (question.format === 'wordbank') {
      return builtWords.length > 0;
    }
    if (question.format === 'matching') {
      return matchedIds.length === (question.matchingPairs?.length ?? 0);
    }
    if (question.format === 'writing_micro') {
      return writingDraft.trim().split(/\s+/).filter(Boolean).length >= 15;
    }
    return false;
  })();

  const handleToggleAudio = () => {
    if (!question.audioScript) return;
    if (isPlayingAudio) {
      stopSpeakingAudio();
      setIsPlayingAudio(false);
    } else {
      playSpokenScript(question.audioScript, {
        rate: playbackRate,
        onStart: () => setIsPlayingAudio(true),
        onEnd: () => setIsPlayingAudio(false),
        onError: () => setIsPlayingAudio(false),
      });
    }
  };

  const handleMatchRightClick = (rightPairId: string) => {
    if (!selectedLeft || matchedIds.includes(rightPairId)) return;
    if (selectedLeft === rightPairId) {
      const nextMatched = [...matchedIds, rightPairId];
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setMatchMistake(null);
    } else {
      setMatchMistake('Not a match — compare the exact academic register and try again.');
      setSelectedLeft(null);
    }
  };

  const handleCheckAnswer = () => {
    if (!question || checked) return;

    let passed = false;

    if (question.format === 'mcq' || question.format === 'tfng' || question.format === 'listening_mcq') {
      passed = selectedOption === question.correctAnswer;
    } else if (question.format === 'wordbank') {
      const assembled = builtWords.map((i) => question.wordBank?.[i] ?? '').join(' ');
      const target = (question.targetSentence ?? []).join(' ');
      passed = assembled.trim() === target.trim();
    } else if (question.format === 'matching') {
      passed = matchedIds.length === (question.matchingPairs?.length ?? 0);
    } else if (question.format === 'writing_micro') {
      const evalRes = evaluateWritingOffline(
        writingDraft,
        45,
        question.keywords ?? [],
        question.sampleBand8 ?? ''
      );
      passed = evalRes.overallBand >= 6.0;
      setWritingFeedbackNote(
        `Estimated Band ${evalRes.overallBand.toFixed(1)} (${evalRes.wordCount} words). ${
          evalRes.improvements[0] || evalRes.strengths[0] || ''
        }`
      );
    }

    setChecked(true);
    setIsCorrect(passed);
    if (passed) {
      setCorrectCount((c) => c + 1);
      setCombo((c) => c + 1);
    } else {
      setCombo(0);
      onLoseHeart();
    }
  };

  const handleNext = () => {
    if (index + 1 < lesson.questions.length) {
      setIndex((i) => i + 1);
    } else {
      setFinished(true);
    }
  };

  const accuracyPct = Math.round((correctCount / Math.max(1, lesson.questions.length)) * 100);
  const earnedXp = Math.max(15, Math.round(lesson.xpReward * (0.5 + (accuracyPct / 100) * 0.5)));

  if (finished) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lesson complete summary"
        className="fixed inset-0 z-50 bg-[#F8FAFC] flex items-center justify-center p-6 overflow-y-auto"
      >
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-6">
          <div className="w-24 h-24 mx-auto rounded-2xl overflow-hidden border border-slate-200 bg-[#F8FAFC]">
            <img
              src="/src/assets/images/mascot_owl_scholar_1798713421535.jpg"
              alt="Celebration scholar owl mascot"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-emerald-700">Lesson Complete</p>
            <h2 className="text-2xl font-extrabold text-slate-900">{lesson.title}</h2>
            <p className="text-sm text-slate-600">
              Your projected Band score and {lesson.subSkillTag} analytics have been updated locally.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500">XP Earned</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-700 font-mono tabular-nums">
                +{earnedXp}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900 font-mono tabular-nums">
                {accuracyPct}%
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500">Correct</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900 font-mono tabular-nums">
                {correctCount}/{lesson.questions.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onComplete({
                lessonId: lesson.id,
                skill: lesson.skill,
                subSkill: lesson.subSkillTag,
                correctCount,
                totalCount: lesson.questions.length,
                xpEarned: earnedXp,
              })
            }
            className="tactile-btn w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm border-b-4 border-emerald-800"
          >
            <span>Continue to Learning Path</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Interactive lesson: ${lesson.title}`}
      className="fixed inset-0 z-50 bg-[#F8FAFC] flex flex-col"
    >
      {/* Top Progress Header */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              stopSpeakingAudio();
              onClose();
            }}
            aria-label="Exit lesson"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-sm font-bold">
            {combo >= 2 && (
              <span className="inline-flex items-center gap-1 text-orange-600">
                <Flame className="w-4 h-4" aria-hidden="true" />
                {combo}x
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-rose-600">
              <Heart className="w-4 h-4 fill-rose-500 text-rose-500" aria-hidden="true" />
              {hearts}
            </span>
          </div>
        </div>
      </div>

      {/* Main Question Stage */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">
              Question {index + 1} of {lesson.questions.length} · {question.subSkill}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
              {question.prompt}
            </h2>
          </div>

          {/* Listening Audio Player */}
          {question.audioScript && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    className="tactile-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold border-b-4 border-sky-800 whitespace-nowrap"
                  >
                    {isPlayingAudio ? (
                      <>
                        <Square className="w-4 h-4 fill-white" aria-hidden="true" />
                        <span>Stop Audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span>Play Recording</span>
                      </>
                    )}
                  </button>
                  <div className="text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">{question.audioSpeaker || 'IELTS Audio Track'}</p>
                    <p>Offline browser speech synthesis</p>
                  </div>
                </div>

                {/* Speed control */}
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {[0.85, 1.0, 1.15].map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      onClick={() => setPlaybackRate(speed)}
                      className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors ${
                        playbackRate === speed
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {speed}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  aria-expanded={showTranscript}
                  className="text-xs font-semibold text-sky-700 hover:text-sky-800 underline underline-offset-4"
                >
                  {showTranscript ? 'Hide audio script' : 'Read transcript (if muted/accessibility)'}
                </button>
              </div>
              {showTranscript && (
                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  “{question.audioScript}”
                </p>
              )}
            </div>
          )}

          {/* Reading Passage Card */}
          {question.passage && (
            <article className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
              <p className="text-xs font-semibold text-slate-500 mb-2">Academic Excerpt</p>
              <p className="text-[15px] text-slate-800 leading-relaxed">
                {question.passage}
              </p>
            </article>
          )}

          {/* Format: MCQ / TFNG / Listening MCQ */}
          {(question.format === 'mcq' || question.format === 'tfng' || question.format === 'listening_mcq') &&
            question.options && (
              <div
                className={
                  question.format === 'tfng'
                    ? 'grid grid-cols-1 sm:grid-cols-3 gap-3'
                    : 'space-y-3'
                }
              >
                {question.options.map((opt, idx) => {
                  const chosen = selectedOption === opt;
                  let stateClass =
                    'bg-white hover:bg-slate-50 border-slate-200 text-slate-800';
                  if (checked) {
                    if (opt === question.correctAnswer) {
                      stateClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                    } else if (chosen && opt !== question.correctAnswer) {
                      stateClass = 'bg-rose-50 border-rose-500 text-rose-950';
                    }
                  } else if (chosen) {
                    stateClass = 'bg-emerald-50/70 border-emerald-600 text-emerald-950 ring-2 ring-emerald-200';
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={checked}
                      onClick={() => setSelectedOption(opt)}
                      className={`tactile-btn w-full text-left px-4 py-3.5 rounded-xl border-2 border-b-4 font-medium text-sm sm:text-[15px] flex items-start gap-3 transition-colors ${stateClass}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-snug">{opt}</span>
                    </button>
                  );
                })}
              </div>
            )}

          {/* Format: Duolingo Word-Bank Sentence Builder */}
          {question.format === 'wordbank' && question.wordBank && (
            <div className="space-y-5">
              <div
                aria-label="Assembled sentence tray"
                className="min-h-[84px] p-4 rounded-2xl bg-white border-2 border-dashed border-slate-300 flex flex-wrap items-center gap-2"
              >
                {builtWords.length === 0 ? (
                  <span className="text-sm text-slate-400">
                    Tap word tiles below in order to build the Band 8.0 sentence…
                  </span>
                ) : (
                  builtWords.map((wordIdx, pos) => (
                    <button
                      key={`${wordIdx}-${pos}`}
                      type="button"
                      disabled={checked}
                      onClick={() => setBuiltWords((prev) => prev.filter((_, p) => p !== pos))}
                      className="tactile-btn px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 border-b-2 text-sm font-semibold text-emerald-950"
                    >
                      {question.wordBank?.[wordIdx]}
                    </button>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {question.wordBank.map((word, wordIdx) => {
                  const used = builtWords.includes(wordIdx);
                  return (
                    <button
                      key={`${word}-${wordIdx}`}
                      type="button"
                      disabled={used || checked}
                      onClick={() => setBuiltWords((prev) => [...prev, wordIdx])}
                      className={`tactile-btn px-3.5 py-2 rounded-xl text-sm font-semibold border border-b-2 transition-colors ${
                        used
                          ? 'bg-slate-100 border-slate-200 text-slate-300 cursor-default'
                          : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                      }`}
                    >
                      {word}
                    </button>
                  );
                })}
              </div>

              {builtWords.length > 0 && !checked && (
                <button
                  type="button"
                  onClick={() => setBuiltWords([])}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear sentence
                </button>
              )}
            </div>
          )}

          {/* Format: Duolingo Pair Matching */}
          {question.format === 'matching' && question.matchingPairs && (
            <div className="space-y-4">
              {matchMistake && (
                <p role="alert" className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
                  {matchMistake}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-slate-500">Prompt Phrase</p>
                  {question.matchingPairs.map((pair) => {
                    const isMatched = matchedIds.includes(pair.id);
                    const isSelected = selectedLeft === pair.id;
                    return (
                      <button
                        key={pair.id}
                        type="button"
                        disabled={isMatched || checked}
                        onClick={() => {
                          setSelectedLeft(pair.id);
                          setMatchMistake(null);
                        }}
                        className={`tactile-btn w-full text-left px-4 py-3 rounded-xl border-2 border-b-4 text-sm font-semibold transition-colors ${
                          isMatched
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : isSelected
                              ? 'bg-sky-50 border-sky-500 text-sky-950'
                              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        {isMatched ? '✓ ' : ''}
                        {pair.left}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-slate-500">Academic Equivalent</p>
                  {shuffledRightPairs.map((pair) => {
                    const isMatched = matchedIds.includes(pair.id);
                    return (
                      <button
                        key={pair.id}
                        type="button"
                        disabled={isMatched || !selectedLeft || checked}
                        onClick={() => handleMatchRightClick(pair.id)}
                        className={`tactile-btn w-full text-left px-4 py-3 rounded-xl border-2 border-b-4 text-sm font-semibold transition-colors ${
                          isMatched
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : selectedLeft
                              ? 'bg-white hover:bg-sky-50 border-slate-300 text-slate-800'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        {isMatched ? '✓ ' : ''}
                        {pair.right}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Format: Writing Micro-Drill */}
          {question.format === 'writing_micro' && (
            <div className="space-y-3">
              <label htmlFor="micro-writing-input" className="block text-xs font-semibold text-slate-600">
                Your Academic Body Paragraph (minimum 15 words to check, 45–80 recommended)
              </label>
              <textarea
                id="micro-writing-input"
                rows={5}
                disabled={checked}
                value={writingDraft}
                onChange={(e) => setWritingDraft(e.target.value)}
                placeholder="Write a crisp claim, causal explanation, and concrete outcome using academic linkers..."
                className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-sm sm:text-[15px] text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>
                  Word count: {writingDraft.trim() ? writingDraft.trim().split(/\s+/).length : 0}
                </span>
                <span>Target: 45–80 words</span>
              </div>
              {checked && question.sampleBand8 && (
                <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1">
                  <p className="text-xs font-bold text-indigo-900">Band 8.5 Model Paragraph</p>
                  <p className="text-sm text-slate-800 leading-relaxed">{question.sampleBand8}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Action & Immediate Feedback Drawer */}
      <footer
        className={`border-t px-4 sm:px-6 py-4 transition-colors ${
          checked
            ? isCorrect
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-rose-50 border-rose-200'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {checked ? (
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                {isCorrect ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span className="text-emerald-900">Correct!</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-5 h-5 text-rose-700 shrink-0" aria-hidden="true" />
                    <span className="text-rose-900">
                      Not quite —{' '}
                      {question.correctAnswer
                        ? `Answer: ${question.correctAnswer}`
                        : question.targetSentence
                          ? `Target: ${question.targetSentence.join(' ')}`
                          : 'Review the Band 8 model above'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {writingFeedbackNote ? `${writingFeedbackNote} ` : ''}
                {question.explanation}
              </p>
              <p className="text-xs font-medium text-slate-600">
                Examiner Tip: {question.bandTip}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              {question.format === 'matching'
                ? `Matched ${matchedIds.length} of ${question.matchingPairs?.length ?? 0} pairs`
                : 'Select your answer to check immediately'}
            </p>
          )}

          {!checked ? (
            <button
              type="button"
              disabled={!canCheck}
              onClick={handleCheckAnswer}
              className="tactile-btn px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 disabled:border-slate-300 text-white font-bold text-sm border-b-4 border-emerald-800 whitespace-nowrap shrink-0"
            >
              Check Answer
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              className={`tactile-btn px-7 py-3 rounded-xl text-white font-bold text-sm border-b-4 whitespace-nowrap shrink-0 ${
                isCorrect
                  ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800'
                  : 'bg-rose-600 hover:bg-rose-500 border-rose-800'
              }`}
            >
              {index + 1 < lesson.questions.length ? 'Continue' : 'Finish Lesson'}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
