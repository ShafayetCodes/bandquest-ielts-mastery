import { useState } from 'react';
import {
  Check,
  Headphones,
  BookOpen,
  PenTool,
  Mic,
  Play,
  RotateCcw,
} from 'lucide-react';
import { IELTS_UNITS, ALL_LESSONS } from '../data/ieltsCurriculum';
import type { IeltsSkill, UserProgress } from '../types/ielts';

interface LearningPathViewProps {
  progress: UserProgress;
  onStartLesson: (lessonId: string) => void;
}

const SKILL_FILTERS: { id: 'all' | IeltsSkill; label: string }[] = [
  { id: 'all', label: 'All Skills' },
  { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading' },
  { id: 'writing', label: 'Writing' },
  { id: 'speaking', label: 'Speaking' },
];

const SKILL_ICON_MAP: Record<IeltsSkill, typeof Headphones> = {
  listening: Headphones,
  reading: BookOpen,
  writing: PenTool,
  speaking: Mic,
};

const SKILL_NODE_STYLES: Record<
  IeltsSkill,
  { activeBg: string; activeBorder: string; ring: string; unitBg: string }
> = {
  listening: {
    activeBg: 'bg-sky-600 hover:bg-sky-500',
    activeBorder: 'border-sky-800',
    ring: 'ring-sky-200',
    unitBg: 'bg-sky-50/70 border-sky-200/80',
  },
  reading: {
    activeBg: 'bg-emerald-600 hover:bg-emerald-500',
    activeBorder: 'border-emerald-800',
    ring: 'ring-emerald-200',
    unitBg: 'bg-emerald-50/70 border-emerald-200/80',
  },
  writing: {
    activeBg: 'bg-indigo-600 hover:bg-indigo-500',
    activeBorder: 'border-indigo-800',
    ring: 'ring-indigo-200',
    unitBg: 'bg-indigo-50/70 border-indigo-200/80',
  },
  speaking: {
    activeBg: 'bg-orange-500 hover:bg-orange-400',
    activeBorder: 'border-orange-700',
    ring: 'ring-orange-200',
    unitBg: 'bg-orange-50/70 border-orange-200/80',
  },
};

export function LearningPathView({
  progress,
  onStartLesson,
}: LearningPathViewProps) {
  const [skillFilter, setSkillFilter] = useState<'all' | IeltsSkill>('all');
  const [mascotFailed, setMascotFailed] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);

  const completedCount = Object.keys(progress.completedLessons).length;
  const totalLessons = ALL_LESSONS.length;
  const nextLesson =
    ALL_LESSONS.find((lesson) => !progress.completedLessons[lesson.id]) ?? ALL_LESSONS[0];

  const visibleUnits =
    skillFilter === 'all'
      ? IELTS_UNITS
      : IELTS_UNITS.filter((u) => u.skill === skillFilter);

  return (
    <div className="space-y-8">
      {/* Focal Hero Banner */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#F8FAFC] border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                  {!mascotFailed ? (
                    <img
                      src="/src/assets/images/mascot_owl_scholar_1798713421535.jpg"
                      alt="BandQuest scholar owl mascot"
                      referrerPolicy="no-referrer"
                      onError={() => setMascotFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <BookOpen className="w-6 h-6 text-emerald-700" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    IELTS Academic Path · {completedCount} of {totalLessons} lessons mastered
                  </p>
                  <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight leading-tight">
                    Build Band {progress.targetBand.toFixed(1)} daily habits
                  </h1>
                </div>
              </div>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-xl">
                Bite-sized drills across Listening, Reading, Writing, and Speaking. Every lesson runs offline on your device and updates your projected Band score immediately.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onStartLesson(nextLesson.id)}
                className="tactile-btn inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold border-b-4 border-emerald-800 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                <span>Start Next: {nextLesson.title}</span>
              </button>
              <span className="text-xs font-medium text-slate-500 font-mono tabular-nums">
                +{nextLesson.xpReward} XP · {nextLesson.estimatedMinutes} min
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[180px] lg:min-h-full bg-emerald-50">
            {!bannerFailed ? (
              <img
                src="/src/assets/images/unit_banner_academic_1798713422700.jpg"
                alt="Illustration of headphones, academic textbooks, and study desk"
                referrerPolicy="no-referrer"
                onError={() => setBannerFailed(true)}
                className="w-full h-full object-cover lg:h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-6 bg-gradient-to-br from-emerald-100 to-sky-100">
                <Headphones className="w-12 h-12 text-emerald-700" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Interactive Skill Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Your Learning Path</h2>
        <div
          role="tablist"
          aria-label="Filter learning units by IELTS skill"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl"
        >
          {SKILL_FILTERS.map((f) => {
            const active = skillFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSkillFilter(f.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Duolingo-style Winding IELTS Units */}
      <div className="space-y-8">
        {visibleUnits.map((unit) => {
          const styles = SKILL_NODE_STYLES[unit.skill];
          const UnitIcon = SKILL_ICON_MAP[unit.skill];
          const unitDoneCount = unit.lessons.filter((l) => Boolean(progress.completedLessons[l.id])).length;

          return (
            <section
              key={unit.id}
              aria-labelledby={`unit-heading-${unit.id}`}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
            >
              {/* Unit Header Banner */}
              <div className={`px-6 py-5 border-b ${styles.unitBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-600 font-mono tabular-nums">
                      Unit 0{unit.unitNumber} · {unitDoneCount} of {unit.lessons.length} completed
                    </p>
                    <h3
                      id={`unit-heading-${unit.id}`}
                      className="text-xl font-extrabold text-slate-900"
                    >
                      {unit.title}
                    </h3>
                    <p className="text-sm text-slate-600 max-w-2xl">{unit.description}</p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <UnitIcon className="w-5 h-5 text-slate-800" aria-hidden="true" />
                  </div>
                </div>
              </div>

              {/* Winding Path Stepping-Stone Nodes */}
              <div className="px-6 py-7 space-y-5">
                {unit.lessons.map((lesson, idx) => {
                  const record = progress.completedLessons[lesson.id];
                  const isCompleted = Boolean(record);
                  const isNextUp = nextLesson.id === lesson.id;
                  const offsetClass =
                    idx % 3 === 1
                      ? 'sm:ml-10'
                      : idx % 3 === 2
                        ? 'sm:ml-20'
                        : '';

                  return (
                    <div
                      key={lesson.id}
                      className={`relative flex items-center gap-4 sm:gap-5 ${offsetClass}`}
                    >
                      {/* Tactile Duolingo Circular Node Button */}
                      <button
                        type="button"
                        onClick={() => onStartLesson(lesson.id)}
                        aria-label={`${isCompleted ? 'Review' : 'Start'} lesson: ${lesson.title}`}
                        className={`tactile-btn w-16 h-16 rounded-full flex items-center justify-center shrink-0 border-b-4 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 ${
                          isCompleted
                            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white'
                            : isNextUp
                              ? `${styles.activeBg} ${styles.activeBorder} text-white ring-4 ${styles.ring}`
                              : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                        }`}
                      >
                        {isCompleted ? (
                          <Check className="w-7 h-7 stroke-[2.75]" aria-hidden="true" />
                        ) : (
                          <UnitIcon className="w-6 h-6" aria-hidden="true" />
                        )}
                      </button>

                      {/* Clean unboxed editorial metadata + single action */}
                      <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-700">{lesson.subSkillTag}</span>
                            <span aria-hidden="true">·</span>
                            <span>{lesson.targetBandRange}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{lesson.estimatedMinutes} min</span>
                            {isCompleted && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                  {record.accuracy}% mastery
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-slate-900 truncate">
                            {lesson.title}
                          </h4>
                          <p className="text-sm text-slate-600">{lesson.subtitle}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onStartLesson(lesson.id)}
                          className={`tactile-btn self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                            isCompleted
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-b-2 border-slate-300'
                              : isNextUp
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-b-4 border-emerald-800'
                                : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 border-b-2'
                          }`}
                        >
                          {isCompleted ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Review</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{isNextUp ? 'Start Lesson' : 'Practice'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
