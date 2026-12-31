import { ArrowRight, Award, Check, ChevronRight, Flame, Heart, Shield, Target, Zap } from 'lucide-react';
import type { NavTab, ProjectedScoreReport, SkillDiagnosis, UserProgress } from '../types/ielts';
import { getTodayIsoDate } from '../utils/ieltsScoring';
import { calculateXpLevel, evaluateAchievements } from '../utils/achievements';
import { skills } from './LearningPathView';
import { IELTS_UNITS } from '../data/ieltsCurriculum';

interface CompanionRailProps {
  activeTab: NavTab;
  progress: UserProgress;
  projected: ProjectedScoreReport;
  diagnosis: SkillDiagnosis;
  onChangeTargetBand: (band: number) => void;
  onLaunchLesson: (lessonId: string) => void;
  onRefillHearts: () => void;
  onOpenAnalytics: (badges?: boolean) => void;
}

export function DailyGoal({ progress }: { progress: UserProgress }) {
  const { todayXp, dailyXpGoal } = progress;
  const percent = Math.min(100, (todayXp / Math.max(1, dailyXpGoal)) * 100);
  return (
    <div className="daily-goal">
      <span>
        <Zap size={20} stroke="#d38300" fill="#ffc52b" aria-hidden="true" />
        {percent === 100 ? 'Goal reached' : 'Daily goal'}
      </span>
      <div className="meter">
        <i style={{ width: `${percent}%` }} />
      </div>
      <strong data-testid="daily-xp-progress">
        {todayXp} / {dailyXpGoal} XP
      </strong>
    </div>
  );
}

function Week({ activeDates }: { activeDates: string[] }) {
  return (
    <div className="week">
      {Array.from({ length: 7 }, (_, index) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - index));
        const iso = getTodayIsoDate(d);
        const studied = activeDates.includes(iso);
        return (
          <div key={iso} title={iso}>
            <span>{d.toLocaleDateString('en', { weekday: 'short' })}</span>
            <div className={studied ? 'studied' : index === 6 ? 'today' : ''}>
              {studied ? <Check size={16} strokeWidth={3} aria-label="Studied" /> : d.getDate()}
            </div>
          </div>
        );
      })}
    </div>
  );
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
  const level = calculateXpLevel(progress.xp);
  const badges = evaluateAchievements(progress);
  const count = badges.filter((b) => b.unlocked).length;
  const complete = projected.measuredSkills.length === IELTS_UNITS.length;
  const priority = diagnosis.priorityAction;

  return (
    <aside aria-label="Study companion summary" className="companion">
      <section className="surface">
        <DailyGoal progress={progress} />
        <div className="streak-head">
          <Flame stroke="#f36b19" fill="#ffad3f" size={23} aria-hidden="true" />
          <h2 data-testid="daily-streak-count">{progress.streakDays}-day streak</h2>
          <span>Best {progress.longestStreak}</span>
        </div>
        <Week activeDates={progress.activeDates} />
      </section>

      {activeTab !== 'analytics' && (
        <section className="surface">
          <div className="target-head">
            <Target size={22} color="#007c5d" aria-hidden="true" />
            <h2>Target band</h2>
            <select
              aria-label="Select target IELTS band"
              value={progress.targetBand}
              onChange={(e) => onChangeTargetBand(Number(e.target.value))}
            >
              {[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((band) => (
                <option value={band} key={band}>
                  {band.toFixed(1)}
                </option>
              ))}
            </select>
          </div>
          <div className="skill-list">
            {IELTS_UNITS.map(({ skill, lessons }) => {
              const { icon: Icon, label } = skills[skill];
              const hasScore = projected.measuredSkills.includes(skill);
              const earned = lessons.filter((l) => progress.completedLessons[l.id]).length;
              return (
                <div data-skill={skill} key={skill}>
                  <Icon size={18} strokeWidth={2.4} aria-hidden="true" />
                  <span>{label}</span>
                  <div className="meter" title={`${earned} of ${lessons.length} lessons`}>
                    <i style={{ width: `${(100 * earned) / lessons.length}%` }} />
                  </div>
                  <b>
                    {earned}/{lessons.length}
                  </b>
                  {hasScore && (
                    <span className="sr-only">Estimated band {projected.bands[skill].toFixed(1)}</span>
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => onOpenAnalytics()} className="rail-link">
            {complete ? (
              <span data-testid="projected-overall-band">
                Estimated band {projected.bands.overall.toFixed(1)}
              </span>
            ) : (
              'View progress'
            )}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </section>
      )}

      <section className="surface">
        <div className="rank-head">
          <Award size={24} stroke="#8153c5" aria-hidden="true" />
          <h2>Level {level.level}</h2>
          <span>{progress.xp} XP</span>
        </div>
        <p className="mt-3 mb-2 text-sm text-slate-600">
          {level.title} · {level.xpToNext} XP to level {level.level + 1}
        </p>
        <div className="meter">
          <i style={{ width: `${level.progressPercent}%`, background: '#9469da' }} />
        </div>
        {activeTab !== 'analytics' && (
          <button type="button" onClick={() => onOpenAnalytics(true)} className="rail-link">
            <span data-testid="unlocked-badge-count">
              {count} of {badges.length} badges
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        )}
        <div className="perks">
          <span>
            <Heart size={16} color="#e74165" fill="#ff7186" aria-label="Hearts" />
            {progress.hearts}/{progress.maxHearts}
          </span>
          <span>
            <Shield size={16} color="#2576c4" />
            {progress.streakFreezes} freeze
          </span>
          {progress.hearts < progress.maxHearts && (
            <button type="button" onClick={onRefillHearts}>
              Refill free
            </button>
          )}
        </div>
      </section>

      {diagnosis.weaknesses.length > 0 && (
        <section className="surface">
          <h2>{priority.headline}</h2>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed">{priority.detail}</p>
          <button type="button" className="rail-link" onClick={() => onLaunchLesson(priority.lessonId)}>
            Practise this skill <ArrowRight size={17} aria-hidden="true" />
          </button>
        </section>
      )}
    </aside>
  );
}
