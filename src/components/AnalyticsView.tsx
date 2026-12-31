import { skills } from './LearningPathView';
import { IELTS_UNITS } from '../data/ieltsCurriculum';
import { nextLessonIn } from '../utils/lessonPath';
import { useState } from 'react';
import {
  ArrowRight,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Trophy,
  Star,
  Headphones,
  Mic,
  Compass,
  Zap,
  Award,
} from 'lucide-react';
import type { AiCoachingPlan, ProjectedScoreReport, SkillDiagnosis, UserProgress } from '../types/ielts';
import { calculateXpLevel, evaluateAchievements, type AchievementBadge } from '../utils/achievements';

const BADGE_ICON_MAP: Record<AchievementBadge['iconKey'], typeof Star> = {
  flame: Flame,
  trophy: Trophy,
  star: Star,
  headphones: Headphones,
  mic: Mic,
  compass: Compass,
  zap: Zap,
  award: Award,
};

interface AnalyticsViewProps {
  progress: UserProgress;
  projected: ProjectedScoreReport;
  diagnosis: SkillDiagnosis;
  onChangeTargetBand: (band: number) => void;
  onLaunchLesson: (lessonId: string) => void;
  onLaunchSpeaking: (promptId?: string) => void;
}

function BandRadarChart({ bands, targetBand }: { bands: ProjectedScoreReport['bands']; targetBand: number }) {
  const cx = 150;
  const cy = 140;
  const maxR = 92;

  const axes = [
    { key: 'listening' as const, label: 'Listening', angle: -Math.PI / 2 },
    { key: 'reading' as const, label: 'Reading', angle: 0 },
    { key: 'writing' as const, label: 'Writing', angle: Math.PI / 2 },
    { key: 'speaking' as const, label: 'Speaking', angle: Math.PI },
  ];

  const pointAt = (bandValue: number, angle: number) => {
    const r = (Math.max(0, Math.min(9, bandValue)) / 9) * maxR;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  };

  const userPolygon = axes.map((a) => pointAt(bands[a.key], a.angle)).join(' ');
  const targetPolygon = axes.map((a) => pointAt(targetBand, a.angle)).join(' ');

  return (
    <svg
      viewBox="0 0 300 280"
      role="img"
      aria-label={`4-skill IELTS Band radar chart: Listening ${bands.listening}, Reading ${bands.reading}, Writing ${bands.writing}, Speaking ${bands.speaking}`}
      className="w-full max-w-[300px] mx-auto"
    >
      {[3, 6, 9].map((level) => (
        <polygon
          key={level}
          points={axes.map((a) => pointAt(level, a.angle)).join(' ')}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="1"
        />
      ))}

      {axes.map((a) => {
        const end = pointAt(9, a.angle).split(',');
        return <line key={a.key} x1={cx} y1={cy} x2={end[0]} y2={end[1]} stroke="#E2E8F0" strokeWidth="1" />;
      })}

      {/* Target Band dashed reference polygon */}
      <polygon points={targetPolygon} fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="4 4" />

      {/* User Projected Band polygon */}
      <polygon points={userPolygon} fill="rgba(22, 163, 74, 0.16)" stroke="#16A34A" strokeWidth="2.5" />

      {axes.map((a) => {
        const [px, py] = pointAt(bands[a.key], a.angle).split(',').map(Number);
        const labelR = maxR + 28;
        const lx = cx + labelR * Math.cos(a.angle);
        const ly = cy + labelR * Math.sin(a.angle);
        return (
          <g key={a.key}>
            <circle cx={px} cy={py} r="4.5" fill="#16A34A" stroke="#FFFFFF" strokeWidth="1.5" />
            <text x={lx} y={ly - 4} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
              {a.label}
            </text>
            <text
              x={lx}
              y={ly + 11}
              textAnchor="middle"
              className="fill-slate-900 text-[12px] font-bold font-mono"
            >
              {bands[a.key].toFixed(1)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function AnalyticsView({
  progress,
  projected,
  diagnosis,
  onChangeTargetBand,
  onLaunchLesson,
  onLaunchSpeaking,
}: AnalyticsViewProps) {
  const [aiPlan, setAiPlan] = useState<AiCoachingPlan | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const complete = projected.measuredSkills.length === IELTS_UNITS.length;
  const historyPoints = [
    ...progress.mockAttempts.map((m) => ({ date: m.dateIso, band: m.overallBand, label: m.title })),
    ...progress.speakingSessions.map((s) => ({
      date: s.dateIso,
      band: s.evaluation.overallBand,
      label: `Speaking: ${s.topic}`,
    })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-8);

  const handleGenerateAiPlan = async () => {
    if (!navigator.onLine) {
      setAiError(
        'You are currently offline. Your local weakness-driven study plan below works fully offline.'
      );
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/ielts/coaching-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetBand: progress.targetBand,
          projectedBands: complete
            ? projected.bands
            : Object.fromEntries(projected.measuredSkills.map((skill) => [skill, projected.bands[skill]])),
          strengths: diagnosis.strengths.map((s) => `${s.subSkill} (Band ${s.estimatedBand})`),
          weaknesses: diagnosis.weaknesses.map((w) => `${w.subSkill} (Band ${w.estimatedBand})`),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiError(data?.error || 'AI study coach is currently unavailable.');
        return;
      }
      setAiPlan(data as AiCoachingPlan);
    } catch {
      setAiError('Could not reach AI study coach. Your offline recommendations remain active.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="surface progress-intro">
        <div className="flex justify-between gap-3 items-start flex-wrap">
          <div>
            <p className="eyebrow">IELTS Academic</p>
            <h1>Your progress</h1>
          </div>
          <label className="target-head">
            <span className="text-sm font-bold">Target band</span>
            <select
              aria-label="Change target IELTS band"
              value={progress.targetBand}
              onChange={(e) => onChangeTargetBand(Number(e.target.value))}
            >
              {[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => (
                <option key={b} value={b}>
                  {b.toFixed(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          {complete ? (
            <>
              <strong className="text-emerald-700">
                Estimated band {projected.bands.overall.toFixed(1)}
              </strong>{' '}
              · {projected.readinessLabel}. This estimate uses your practice results. Only an IELTS test gives
              you an official score.
            </>
          ) : (
            `You've practised ${projected.measuredSkills.length} of 4 skills. Complete a lesson in each skill to see an overall band estimate.`
          )}
        </p>
        <div className="skill-scores">
          {IELTS_UNITS.map(({ skill, lessons }) => {
            const { label, icon: Icon } = skills[skill];
            const next = nextLessonIn(lessons, progress.completedLessons);
            const assessed = projected.measuredSkills.includes(skill);
            return (
              <button
                type="button"
                key={skill}
                data-skill={skill}
                aria-label={`Practise ${label}: ${next.title}`}
                onClick={() => onLaunchLesson(next.id)}
              >
                <Icon size={23} strokeWidth={2.3} />
                <strong>{label}</strong>
                <span>
                  {assessed ? `Est. ${projected.bands[skill].toFixed(1)}` : 'Start'} <ArrowRight size={15} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {(complete || historyPoints.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {complete && (
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Skills and target</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  The green shape shows your estimates. The dashed line marks band{' '}
                  {progress.targetBand.toFixed(1)}.
                </p>
              </div>
              <div className="py-3">
                <BandRadarChart bands={projected.bands} targetBand={progress.targetBand} />
              </div>
            </div>
          )}
          <div
            className={`${complete ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-2xl p-6 space-y-5`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent estimates</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mock tests and speaking practice, oldest first
                </p>
              </div>
              <TrendingUp className="w-5 h-5 text-emerald-600" aria-hidden="true" />
            </div>

            {historyPoints.length > 0 ? (
              <div className="space-y-3">
                <div className="pt-4 pb-3 px-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-end gap-3 overflow-x-auto">
                  {historyPoints.map((pt, idx) => {
                    const pct = Math.max(16, Math.round((pt.band / 9) * 100));
                    return (
                      <div key={`${pt.date}-${idx}`} className="flex-1 flex flex-col items-center gap-1.5">
                        <span className="text-[11px] font-mono font-bold text-slate-800 tabular-nums">
                          {pt.band.toFixed(1)}
                        </span>
                        <div className="h-28 w-full flex items-end justify-center">
                          <div
                            className="w-full min-w-6 max-w-[44px] bg-emerald-500 rounded-t-lg transition-all duration-300"
                            style={{ height: `${pct}%` }}
                            title={`${pt.label}: Band ${pt.band.toFixed(1)}`}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                          {pt.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  {projected.measuredSkills.map((sk) => {
                    const val = projected.bands[sk];
                    const delta = Number((val - progress.targetBand).toFixed(1));
                    return (
                      <div key={sk} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                        <p className="text-xs text-slate-500 capitalize">{sk}</p>
                        <p className="text-base font-extrabold text-slate-900 font-mono tabular-nums">
                          {val.toFixed(1)}
                        </p>
                        <p
                          className={`text-[11px] font-mono font-semibold tabular-nums ${
                            delta >= 0 ? 'text-emerald-700' : 'text-orange-700'
                          }`}
                        >
                          {delta >= 0 ? `+${delta.toFixed(1)} vs goal` : `${delta.toFixed(1)} vs goal`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Complete a mock test or speaking practice turn to visualize your Band progression.
              </p>
            )}
          </div>
        </section>
      )}
      {diagnosis.allSubSkills.length > 0 && (
        <>
          {/* Detailed Strengths & Weaknesses */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* At or above target */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                <h2 className="text-lg font-extrabold text-slate-900">At or above target</h2>
              </div>
              {diagnosis.strengths.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Complete more drills to surface your top IELTS strengths.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {diagnosis.strengths.map((item) => (
                    <div key={item.subSkill} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-bold text-slate-900">{item.subSkill}</h3>
                        <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                          Band {item.estimatedBand.toFixed(1)} · {item.accuracyPercent}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 capitalize">
                        {item.skill} · {item.sampleCount} evaluated{' '}
                        {item.sampleCount === 1 ? 'task' : 'tasks'}
                      </p>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Try this skill again next week to see how much you remember.
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Priority Weaknesses + Actionable Suggestions */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-orange-600" aria-hidden="true" />
                <h2 className="text-lg font-extrabold text-slate-900">Where to practise</h2>
              </div>
              {diagnosis.weaknesses.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Your recorded skills meet your target. Try a timed mock for another check.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {diagnosis.weaknesses.map((item) => (
                    <div key={item.subSkill} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-bold text-slate-900">{item.subSkill}</h3>
                        <span className="font-mono text-xs font-bold text-orange-700 tabular-nums">
                          Band {item.estimatedBand.toFixed(1)} · {item.accuracyPercent}%
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">{item.suggestion}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onLaunchLesson(item.recommendedLessonId)}
                          className="tactile-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border-b-2 border-emerald-800 whitespace-nowrap"
                        >
                          <span>Start drill</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        {item.recommendedSpeakingId && (
                          <button
                            type="button"
                            onClick={() => onLaunchSpeaking(item.recommendedSpeakingId)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
                          >
                            Practise speaking
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {(diagnosis.weaknesses.length > 0 || aiPlan || complete) && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {aiPlan ? aiPlan.headline : 'Your study plan'}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {aiPlan
                      ? aiPlan.weeklyFocus
                      : 'Use your recent results to plan your next practice session.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleGenerateAiPlan}
                  className="tactile-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>{aiLoading ? 'Synthesizing Plan...' : 'Ask the AI coach'}</span>
                </button>
              </div>

              {aiError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5"
                >
                  {aiError}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(
                  aiPlan?.actionSteps ??
                  diagnosis.weaknesses.map((w, i) => ({
                    title: `Step ${i + 1}: ${w.subSkill}`,
                    skill: w.skill,
                    routine: w.suggestion,
                    expectedGain: 'Practice',
                  }))
                ).map((step) => (
                  <div
                    key={step.title}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-500 capitalize">
                        {step.skill} · {step.expectedGain}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900">{step.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{step.routine}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {/* Achievement Badges & XP Progression Showcase */}
      {(() => {
        const levelInfo = calculateXpLevel(progress.xp);
        const badges = evaluateAchievements(progress);
        const unlockedCount = badges.filter((b) => b.unlocked).length;
        return (
          <section
            aria-labelledby="achievements-heading"
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-700">
                  Level {levelInfo.level} · {levelInfo.title} · {unlockedCount} of {badges.length} unlocked
                </p>
                <h2 id="achievements-heading" className="text-lg font-extrabold text-slate-900">
                  Your badges
                </h2>
              </div>
              <div className="text-right font-mono tabular-nums">
                <p className="text-sm font-bold text-slate-900">{levelInfo.currentXp} XP</p>
                <p className="text-xs text-slate-500">
                  {levelInfo.xpToNext} XP to Level {levelInfo.level + 1}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {badges.map((badge) => {
                const Icon = BADGE_ICON_MAP[badge.iconKey];
                return (
                  <div
                    key={badge.id}
                    className={`p-4 rounded-xl border flex items-start gap-3.5 transition-colors ${
                      badge.unlocked
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-slate-50/80 border-slate-200/80'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        badge.unlocked
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-white text-slate-400 border-slate-200'
                      }`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{badge.title}</h3>
                        <span
                          className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                            badge.unlocked ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {badge.unlocked
                            ? `Unlocked · +${badge.xpBonus} XP`
                            : `${badge.currentValue}/${badge.targetValue}`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{badge.description}</p>
                      <div className="h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            badge.unlocked ? 'bg-emerald-600' : 'bg-amber-500'
                          }`}
                          style={{ width: `${badge.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
