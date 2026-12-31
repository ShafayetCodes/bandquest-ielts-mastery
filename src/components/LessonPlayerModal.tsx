import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  X,
  Heart,
  Volume2,
  Check,
  Trophy,
  Zap,
  BookOpen,
  Square,
  CheckCircle2,
  AlertCircle,
  Flame,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { tileOrder } from '../utils/lessonPath';
import './LessonPlayerModal.css';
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

  const [missed, setMissed] = useState<number[]>([]);
  const [inReview, setInReview] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [fixed, setFixed] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const count = inReview ? missed.length : lesson.questions.length;
  const question = lesson.questions[inReview ? missed[index] : index];
  const pairs = question.matchingPairs ?? [];
  const shuffledRightPairs = tileOrder(pairs.length).map((i) => pairs[i]);

  const exit = () => {
    stopSpeakingAudio();
    setIsPlayingAudio(false);
    if (
      finished ||
      inReview ||
      !(index || checked || selectedOption || writingDraft || builtWords.length || matchedIds.length)
    ) {
      onClose();
    } else {
      setConfirmExit(true);
    }
  };

  useEffect(() => {
    const node = dialog.current!;
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = original;
      stopSpeakingAudio();
    };
  }, []);

  useEffect(() => {
    stage.current?.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [index, finished, inReview, confirmExit]);

  useLayoutEffect(() => {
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
    setAudioError(false);
  }, [index, lesson.id, inReview]);

  const progressPct = Math.round(((index + (checked ? 1 : 0)) / count) * 100);

  const canCheck = (() => {
    if (!question) return false;
    if (question.format === 'mcq' || question.format === 'tfng' || question.format === 'listening_mcq') {
      return selectedOption.length > 0;
    }
    if (question.format === 'wordbank') {
      return builtWords.length === question.targetSentence?.length;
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
      setAudioError(false);
      playSpokenScript(question.audioScript, {
        rate: playbackRate,
        onStart: () => setIsPlayingAudio(true),
        onEnd: () => setIsPlayingAudio(false),
        onError: () => {
          setIsPlayingAudio(false);
          setAudioError(true);
          setShowTranscript(true);
        },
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
      setMatchMistake('Try a different pair. Look for a similar meaning.');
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

    stopSpeakingAudio();
    setIsPlayingAudio(false);
    setIsPlayingAudio(false);
    setChecked(true);
    setIsCorrect(passed);
    if (passed) {
      if (inReview) setFixed((c) => c + 1);
      else setCorrectCount((c) => c + 1);
      setCombo((c) => c + 1);
    } else {
      setCombo(0);
      if (!inReview) {
        setMissed((prev) => [...prev, index]);
        onLoseHeart();
      }
    }
  };

  const handleNext = () => {
    stopSpeakingAudio();
    if (index + 1 < count) {
      setIndex((i) => i + 1);
    } else {
      // Save on reaching the summary. A focused retry never awards a second result.
      if (!inReview) {
        onComplete({
          lessonId: lesson.id,
          skill: lesson.skill,
          subSkill: lesson.subSkillTag,
          correctCount,
          totalCount: count,
          xpEarned: earnedXp,
        });
      }
      setFinished(true);
    }
  };

  const accuracyPct = Math.round((correctCount / Math.max(1, lesson.questions.length)) * 100);
  const earnedXp = Math.max(15, Math.round(lesson.xpReward * (0.5 + (accuracyPct / 100) * 0.5)));

  const hint =
    question.format === 'matching'
      ? `${matchedIds.length} of ${pairs.length} pairs matched`
      : question.format === 'writing_micro'
        ? 'Write at least 15 words.'
        : question.format === 'wordbank'
          ? 'Use every tile. Tap a word to undo it.'
          : 'Choose one answer.';

  return (
    <dialog
      className="player"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        exit();
      }}
      aria-label={finished ? 'Lesson complete summary' : `Interactive lesson: ${lesson.title}`}
    >
      {finished ? (
        <div className="summary-wrap">
          <div className="summary surface">
            <div className="celebrate">
              <img src="/scholar.webp" alt="" />
              <Trophy fill="#ffc332" />
            </div>
            <h2 tabIndex={-1} ref={title}>
              {inReview ? 'Review complete' : 'Lesson complete!'}
            </h2>
            <p>
              {inReview
                ? `You got ${fixed} of ${count} right on your second try. Your first score stays the same.`
                : lesson.title}
            </p>
            {!inReview && (
              <div className="reward-row">
                <strong>
                  <Zap fill="#ffc332" color="#b56500" /> +{earnedXp} XP
                </strong>
                <strong>
                  <Check color="#008360" /> {correctCount}/{count} correct
                </strong>
              </div>
            )}
            {!!missed.length && !inReview && (
              <button
                type="button"
                className="primary-action"
                onClick={() => {
                  setIndex(0);
                  setCombo(0);
                  setInReview(true);
                  setFinished(false);
                }}
              >
                <RotateCcw size={18} /> Retry {missed.length} missed{' '}
                {missed.length === 1 ? 'question' : 'questions'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={missed.length && !inReview ? 'subtle' : 'primary-action'}
            >
              Back to practice <ArrowRight size={18} />
            </button>
          </div>
        </div>
      ) : confirmExit ? (
        <div className="summary-wrap">
          <div className="summary surface">
            <h2 ref={title} tabIndex={-1}>
              Leave this lesson?
            </h2>
            <p>You'll lose this attempt. Your previous results will stay on this device.</p>
            <button type="button" className="primary-action" onClick={() => setConfirmExit(false)}>
              Keep practising
            </button>
            <button type="button" className="subtle" onClick={onClose}>
              Leave lesson
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="lesson-bar">
            <div>
              <button type="button" onClick={exit} aria-label="Exit lesson">
                <X />
              </button>
              <div
                className="meter"
                role="progressbar"
                aria-label="Questions answered"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <i style={{ width: `${progressPct}%` }} />
              </div>
              {combo >= 2 && (
                <span className="text-orange-700">
                  <Flame fill="#ffaa4d" size={19} />
                  {combo}×
                </span>
              )}
              {inReview ? (
                <span className="text-emerald-700">Retry</span>
              ) : (
                <span className="text-rose-700">
                  <Heart size={20} fill="#fc5278" stroke="#e53355" />
                  {hearts}
                </span>
              )}
            </div>
          </div>
          <div ref={stage} className="question-scroll">
            <div className="question-content space-y-5">
              <div>
                <p className="question-meta">
                  {inReview ? 'Retry' : 'Question'} {index + 1} of {count} · {question.subSkill}
                </p>
                <h2 className="question-title" tabIndex={-1} ref={title}>
                  {question.prompt}
                </h2>
              </div>

              {question.audioScript && (
                <section className="audio-block">
                  <div className="audio-strip">
                    <button
                      type="button"
                      className="listen"
                      onClick={handleToggleAudio}
                      aria-label={isPlayingAudio ? 'Stop audio' : 'Play audio'}
                    >
                      {isPlayingAudio ? <Square size={20} fill="currentColor" /> : <Volume2 size={25} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <strong>{isPlayingAudio ? 'Playing…' : 'Play audio'}</strong>
                      <div className="wave" aria-hidden="true" data-playing={isPlayingAudio}>
                        {[
                          7, 12, 21, 13, 8, 17, 9, 20, 26, 15, 9, 15, 13, 7, 17, 23, 12, 7, 15, 18, 9, 11, 24,
                          18, 12, 8, 16, 23, 15, 10, 7, 15, 20, 13, 7,
                        ].map((h, i) => (
                          <i key={i} style={{ height: h, animationDelay: `-${(i * 137) % 600}ms` }} />
                        ))}
                      </div>
                    </div>
                    <select
                      aria-label="Playback speed"
                      value={playbackRate}
                      disabled={isPlayingAudio}
                      onChange={(e) => setPlaybackRate(Number(e.target.value))}
                    >
                      {[0.85, 1, 1.15].map((speed) => (
                        <option key={speed} value={speed}>
                          {speed}×
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="audio-options">
                    <span>{question.audioSpeaker?.split(' (')[0] || 'Listening practice'}</span>
                    <button
                      type="button"
                      onClick={() => setShowTranscript((v) => !v)}
                      aria-expanded={showTranscript}
                    >
                      {showTranscript ? 'Hide transcript' : 'Read transcript'}
                    </button>
                  </div>
                  {audioError && (
                    <p role="status" className="font-semibold text-sky-900">
                      Audio is unavailable. Use the transcript to continue.
                    </p>
                  )}
                  {showTranscript && (
                    <p className="mt-2 text-[15px] leading-relaxed">{question.audioScript}</p>
                  )}
                </section>
              )}

              {/* Reading Passage Card */}
              {question.passage && (
                <article className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                  <p className="text-xs font-semibold text-slate-500 mb-2">Academic Excerpt</p>
                  <p className="text-[15px] text-slate-800 leading-relaxed">{question.passage}</p>
                </article>
              )}

              {/* Format: MCQ / TFNG / Listening MCQ */}
              {(question.format === 'mcq' ||
                question.format === 'tfng' ||
                question.format === 'listening_mcq') &&
                question.options && (
                  <div
                    className={
                      question.format === 'tfng' ? 'grid grid-cols-1 sm:grid-cols-3 gap-3' : 'space-y-3'
                    }
                  >
                    {question.options.map((opt, idx) => {
                      const chosen = selectedOption === opt;
                      const answer = checked && opt === question.correctAnswer;
                      let stateClass = 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800';
                      if (checked) {
                        if (opt === question.correctAnswer) {
                          stateClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                        } else if (chosen && opt !== question.correctAnswer) {
                          stateClass = 'bg-rose-50 border-rose-500 text-rose-950';
                        }
                      } else if (chosen) {
                        stateClass =
                          'bg-emerald-50/70 border-emerald-600 text-emerald-950 ring-2 ring-emerald-200';
                      }

                      return (
                        <button
                          key={opt}
                          aria-pressed={chosen}
                          data-option={idx + 1}
                          type="button"
                          disabled={checked}
                          onClick={() => setSelectedOption(opt)}
                          className={`tactile-btn w-full text-left px-4 py-3.5 rounded-xl border-2 border-b-4 font-medium text-sm sm:text-[15px] flex items-start gap-3 transition-colors ${stateClass}`}
                        >
                          <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {answer ? (
                              <Check size={17} aria-label="Correct answer" />
                            ) : checked && chosen ? (
                              <X size={17} aria-label="Incorrect" />
                            ) : (
                              String.fromCharCode(65 + idx)
                            )}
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
                      <span className="text-sm text-slate-400">Tap the words below to build a sentence.</span>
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
                    {tileOrder(question.wordBank.length).map((wordIdx) => {
                      const word = question.wordBank![wordIdx];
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
                    <p
                      role="alert"
                      className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5"
                    >
                      {matchMistake}
                    </p>
                  )}
                  <div className="pair-grid grid grid-cols-2 gap-2 sm:gap-4">
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-slate-500">Phrase</p>
                      {question.matchingPairs.map((pair) => {
                        const isMatched = matchedIds.includes(pair.id);
                        const isSelected = selectedLeft === pair.id;
                        return (
                          <button
                            key={pair.id}
                            type="button"
                            aria-pressed={isSelected}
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
                      <p className="text-xs font-semibold text-slate-500">Match</p>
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
                    Your paragraph
                  </label>
                  <textarea
                    id="micro-writing-input"
                    rows={5}
                    disabled={checked}
                    value={writingDraft}
                    onChange={(e) => setWritingDraft(e.target.value)}
                    placeholder="Make your point, explain why and give an example."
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
                      <p className="text-xs font-bold text-indigo-900">Example paragraph</p>
                      <p className="text-sm text-slate-800 leading-relaxed">{question.sampleBand8}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          <footer className={checked ? (isCorrect ? 'feedback good' : 'feedback revise') : 'feedback'}>
            <div>
              {checked ? (
                <div className="explanation" key={question.id} role="status">
                  <h3>
                    {isCorrect ? <CheckCircle2 size={21} /> : <AlertCircle size={21} />}
                    {isCorrect ? 'Well done!' : 'Let’s review'}
                  </h3>
                  {!isCorrect && (question.correctAnswer || question.targetSentence) && (
                    <p>
                      <strong>Answer</strong> · {question.correctAnswer || question.targetSentence?.join(' ')}
                    </p>
                  )}
                  {writingFeedbackNote && <p>{writingFeedbackNote}</p>}
                  <p>{question.explanation}</p>
                  <details>
                    <summary>
                      <BookOpen size={15} /> Exam tip
                    </summary>
                    {question.bandTip}
                  </details>
                </div>
              ) : (
                <p className="hint" aria-live="polite">
                  {canCheck ? 'Ready to check' : hint}
                </p>
              )}
              <button
                type="button"
                disabled={!checked && !canCheck}
                className="primary-action"
                onClick={checked ? handleNext : handleCheckAnswer}
              >
                {!checked
                  ? 'Check answer'
                  : index + 1 < count
                    ? 'Continue'
                    : inReview
                      ? 'Finish review'
                      : 'Finish lesson'}
                {checked && <ArrowRight size={18} aria-hidden="true" />}
              </button>
            </div>
          </footer>
        </>
      )}
    </dialog>
  );
}
