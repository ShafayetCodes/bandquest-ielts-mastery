import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Headphones,
  LayoutGrid,
  Mic,
  PenLine,
  Play,
  RotateCcw,
  Sparkle,
  Zap,
} from 'lucide-react';
import { IELTS_UNITS, ALL_LESSONS } from '../data/ieltsCurriculum';
import type { IeltsSkill, UserProgress } from '../types/ielts';
import { nextLessonIn, shortTitle } from '../utils/lessonPath';
import './LearningPathView.css';

interface LearningPathViewProps {
  progress: UserProgress;
  onStartLesson: (lessonId: string) => void;
}

export const skills = {
  listening: { label: 'Listening', icon: Headphones },
  reading: { label: 'Reading', icon: BookOpen },
  writing: { label: 'Writing', icon: PenLine },
  speaking: { label: 'Speaking', icon: Mic },
};

function ScholarScene() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="sun" />
      <div className="cloud bank" />
      <div className="cloud wisp" />
      <div className="hill distant" />
      <div className="hill near" />
      <Sparkle className="glint first" />
      <Sparkle className="glint second" />
      <Sparkle className="glint third" />
      <img fetchPriority="high" width="620" height="620" src="/scholar.webp" alt="" />
    </div>
  );
}

export function LearningPathView({ progress, onStartLesson }: LearningPathViewProps) {
  const [filter, setFilter] = useState<'all' | IeltsSkill>('all');
  const units = IELTS_UNITS.filter((u) => filter === 'all' || u.skill === filter);
  const lessons = filter === 'all' ? ALL_LESSONS : units.flatMap((u) => u.lessons);
  const records = progress.completedLessons;
  const count = lessons.filter((l) => records[l.id]).length;
  const next = nextLessonIn(lessons, records);
  const SkillIcon = skills[next.skill].icon;
  const review = !!records[next.id];
  const prefix = next.title.match(/^(Part|Section|Task) \d+(?=:)/)?.[0];

  return (
    <div className="learn">
      <section className="next-up" aria-label="Recommended lesson">
        <ScholarScene />
        <div className="hero-info" aria-live="polite">
          <p className="hero-label">
            <SkillIcon size={16} strokeWidth={2.7} aria-hidden="true" />
            {skills[next.skill].label} · {prefix || `Lesson ${next.order}`}
          </p>
          <h1>{shortTitle(next.title)}</h1>
          <p className="hero-tip">{next.subtitle}</p>
          <div className="lesson-facts">
            <span>
              <Clock3 size={15} aria-hidden="true" /> {next.estimatedMinutes} min
            </span>
            <span>
              <Zap size={16} stroke="#c07400" fill="#ffbf20" aria-hidden="true" /> Up to {next.xpReward} XP
            </span>
          </div>
        </div>
        <button className="primary-action" type="button" onClick={() => onStartLesson(next.id)}>
          {review ? 'Review lesson' : count ? 'Continue learning' : 'Start lesson'}
          <ArrowRight size={20} strokeWidth={2.7} aria-hidden="true" />
        </button>
      </section>

      <div className="path-heading">
        <h2>Learning path</h2>
        <span aria-live="polite">
          {count} of {lessons.length} complete
        </span>
      </div>
      <div className="skill-switch" role="group" aria-label="Filter by skill">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          <LayoutGrid aria-hidden="true" />
          <span>All</span>
        </button>
        {IELTS_UNITS.map(({ skill }) => {
          const { label, icon: Icon } = skills[skill];
          return (
            <button
              key={skill}
              type="button"
              data-skill={skill}
              aria-pressed={filter === skill}
              onClick={() => setFilter(skill)}
            >
              <Icon aria-hidden="true" /> <span>{label}</span>
            </button>
          );
        })}
      </div>

      {units.map((unit) => {
        const done = unit.lessons.filter((l) => records[l.id]).length;
        const Icon = skills[unit.skill].icon;
        return (
          <section
            key={unit.id}
            className="path-unit surface"
            data-skill={unit.skill}
            aria-labelledby={unit.id}
          >
            <div className="unit-heading">
              <span className="unit-icon">
                <Icon strokeWidth={2.4} aria-hidden="true" />
              </span>
              <div>
                <p>Unit {String(unit.unitNumber).padStart(2, '0')}</p>
                <h3 id={unit.id}>{unit.title}</h3>
              </div>
              <div className="unit-meter" aria-label={`${done} of ${unit.lessons.length} lessons complete`}>
                {unit.lessons.map((l) => (
                  <i key={l.id} className={records[l.id] ? 'filled' : ''} />
                ))}
              </div>
            </div>
            <ol className="steps">
              {unit.lessons.map((lesson) => {
                const record = records[lesson.id];
                const current = lesson.id === next.id;
                return (
                  <li key={lesson.id}>
                    <button
                      type="button"
                      onClick={() => onStartLesson(lesson.id)}
                      className="lesson-step"
                      aria-current={current ? 'step' : undefined}
                      aria-label={`${record ? 'Review' : 'Start'} lesson: ${lesson.title}`}
                    >
                      <span className={`stone ${record ? 'done' : current ? 'ready' : ''}`}>
                        {record ? (
                          <Check size={23} strokeWidth={3.5} />
                        ) : current ? (
                          <Play fill="currentColor" size={19} />
                        ) : (
                          lesson.order
                        )}
                      </span>
                      <span className="step-copy">
                        <strong>{lesson.title}</strong>
                        <span>
                          {lesson.estimatedMinutes} min ·{' '}
                          {record ? `Best ${record.accuracy}%` : lesson.subSkillTag}
                        </span>
                      </span>
                      <span className="step-action">
                        {current && <span>{record ? 'Review' : 'Next up'}</span>}
                        {record ? <RotateCcw size={17} /> : <ChevronRight size={20} />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
