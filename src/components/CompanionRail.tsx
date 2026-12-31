import {
  Flame,
  Heart,
  Shield,
  Target,
  ArrowRight,
  Sparkles,
  Award,
  Trophy,
  Zap,
  Star,
  Headphones,
  Mic,
  Compass,
} from 'lucide-react';
import type {
  NavTab,
  ProjectedScoreReport,
  SkillDiagnosis,
  UserProgress,
} from '../types/ielts';
import { getTodayIsoDate } from '../utils/ieltsScoring';
import {
  calculateXpLevel,
  evaluateAchievements,
  type AchievementBadge,
} from '../utils/achievements';

interface CompanionRailProps {
  activeTab: NavTab;
  progress: UserProgress;
  projected: ProjectedScoreReport;
  diagnosis: SkillDiagnosis;
  onChangeTargetBand: (band: number) => void;
  onLaunchLesson: (lessonId: string) => void;
  onRefillHearts: () => void;
  onOpenAnalytics: () => void;
}

const TARGET_OPTIONS = [6.5, 7.0, 7.5, 8.0, 8.5];

const SKILL_ROWS: { key: 'listening' | 'reading' | 'writing' | 'speaking'; label: string; barClass: string }[] = [
  { key: 'listening', label: 'Listening', barClass: 'bg-sky-600' },
  { key: 'reading', label: 'Reading', barClass: 'bg-emerald-600' },
  { key: 'writing', label: 'Writing', barClass: 'bg-indigo-600' },
  { key: 'speaking', label: 'Speaking', barClass: 'bg-orange-500' },
];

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

function getLast7Days(): { iso: string; short: string }[] {
  const days: { iso: string; short: string }[] = [];
  const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({
      iso: getTodayIsoDate(d),
      short: labels[d.getDay()],
    });
  }
  return days;
}

export function CompanionRail({
  activeTab,
  progress,
  projected,
  diagnosis,
  onChangeTargetBand,
  onLaunchLesson,
  onRefillHearts,
  onOpenAnalytics,
}: CompanionRailProps) {
  const last7 = getLast7Days();
  const xpPct = Math.min(100, Math.round((progress.todayXp / Math.max(1, progress.dailyXpGoal)) * 100));
  const levelInfo = calculateXpLevel(progress.xp);
  const badges = evaluateAchievements(progress);
  const unlockedBadges = badges.filter((b) => b.unlocked);

  return (
    <aside aria-label="Study companion summary" className="space-y-5">
      {/* Projected IELTS Band Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Projected IELTS Band</p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span
                data-testid="projected-overall-band"
                className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums"
              >
                {projected.bands.overall.toFixed(1)}
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {projected.readinessLabel}
              </span>
            </div>
          </div>
          {activeTab !== 'analytics' && (
            <button
              type="button"
              onClick={onOpenAnalytics}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Full report
            </button>
          )}
        </div>

        {/* Target Band segmented selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <Target className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              Target Band
            </span>
            <span className="font-mono tabular-nums">
              {projected.gapToTarget > 0
                ? `${projected.gapToTarget.toFixed(1)} band to go`
                : 'Target met'}
            </span>
          </div>
          <div
            role="group"
            aria-label="Select target IELTS band"
            className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-xl"
          >
            {TARGET_OPTIONS.map((band) => {
              const active = progress.targetBand === band;
              return (
                <button
                  key={band}
                  type="button"
                  onClick={() => onChangeTargetBand(band)}
                  className={`py-1.5 text-xs font-mono font-semibold tabular-nums rounded-lg transition-colors ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {band.toFixed(1)}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Skill sub-bands */}
        <div className="space-y-2.5 pt-1">
          {SKILL_ROWS.map((row) => {
            const val = projected.bands[row.key];
            const pct = Math.min(100, Math.round((val / 9) * 100));
            return (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{row.label}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {val.toFixed(1)}
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Gamified Daily Streak, XP Level & Achievements Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5 text-orange-600" aria-hidden="true" />
            </div>
            <div>
              <p
                data-testid="daily-streak-count"
                className="text-lg font-extrabold text-slate-900 leading-tight"
              >
                <span className="font-mono tabular-nums">{progress.streakDays}</span> day streak
              </p>
              <p className="text-xs text-slate-500">
                Best <span className="font-mono tabular-nums">{progress.longestStreak}</span> · Level{' '}
                <span className="font-mono tabular-nums">{levelInfo.level}</span> {levelInfo.title}
              </p>
            </div>
          </div>
        </div>

        {/* 7-day activity calendar */}
        <div className="grid grid-cols-7 gap-1.5" aria-label="Last 7 days study streak">
          {last7.map((day) => {
            const active = progress.activeDates.includes(day.iso);
            return (
              <div key={day.iso} className="flex flex-col items-center gap-1">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                    active
                      ? 'bg-orange-500 text-white'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                  title={`${day.iso}: ${active ? 'Completed' : 'Rest day'}`}
                >
                  {active ? '✓' : day.short}
                </div>
                <span className="text-[11px] text-slate-500 font-medium">{day.short}</span>
              </div>
            );
          })}
        </div>

        {/* Daily XP Quest & Rank XP Progress */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Daily XP Quest</span>
              <span
                data-testid="daily-xp-progress"
                className="font-mono font-semibold text-slate-900 tabular-nums"
              >
                {progress.todayXp} / {progress.dailyXpGoal} XP
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-medium">
                Rank XP · <span className="font-mono tabular-nums font-semibold text-slate-800">{levelInfo.currentXp}</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {levelInfo.xpToNext} XP to Lv {levelInfo.level + 1}
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full transition-all duration-300"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Compact Achievement Badges Preview */}
        <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Achievement Badges ·{' '}
              <span data-testid="unlocked-badge-count" className="font-mono tabular-nums text-emerald-700">
                {unlockedBadges.length}/{badges.length}
              </span>
            </span>
            {activeTab !== 'analytics' && (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
              >
                View all
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {badges.slice(0, 4).map((badge) => {
              const Icon = BADGE_ICON_MAP[badge.iconKey];
              return (
                <div
                  key={badge.id}
                  title={`${badge.title}: ${badge.description}`}
                  className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-center ${
                    badge.unlocked
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200/80 text-slate-400'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${badge.unlocked ? 'text-emerald-700' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-semibold leading-tight line-clamp-1">
                    {badge.title.split(' ')[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Hearts & Streak Freeze row */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-3 text-slate-700 font-medium">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" aria-hidden="true" />
              {progress.hearts}/{progress.maxHearts}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Shield className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
              {progress.streakFreezes} freeze
            </span>
          </div>
          {progress.hearts < progress.maxHearts && (
            <button
              type="button"
              onClick={onRefillHearts}
              className="font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Refill free
            </button>
          )}
        </div>
      </section>

      {/* Priority Weak-Spot Coach Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
          <span>Highest-Impact Focus</span>
        </div>
        <h3 className="text-base font-bold text-slate-900">
          {diagnosis.priorityAction.headline}
        </h3>
        <p className="text-sm text-slate-600 leading-relaxed">
          {diagnosis.priorityAction.detail}
        </p>
        <button
          type="button"
          onClick={() => onLaunchLesson(diagnosis.priorityAction.lessonId)}
          className="tactile-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold border-b-4 border-emerald-800"
        >
          <span>Practice Weak Spot</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </section>
    </aside>
  );
}

