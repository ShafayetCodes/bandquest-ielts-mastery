import type { IeltsSkill, UserProgress } from '../types/ielts';
import { computeProjectedBands } from './ieltsScoring';

export interface XpLevelInfo {
  level: number;
  title: string;
  currentXp: number;
  levelStartXp: number;
  nextLevelXp: number;
  progressPercent: number;
  xpToNext: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  category: 'streak' | 'xp' | 'mastery' | 'speaking';
  iconKey: 'flame' | 'trophy' | 'star' | 'headphones' | 'mic' | 'compass' | 'zap' | 'award';
  unlocked: boolean;
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  xpBonus: number;
}

const LEVEL_THRESHOLDS: { level: number; title: string; minXp: number }[] = [
  { level: 1, title: 'Band Seeker', minXp: 0 },
  { level: 2, title: 'Academic Apprentice', minXp: 150 },
  { level: 3, title: 'Band 7 Contender', minXp: 350 },
  { level: 4, title: 'Rhetoric Scholar', minXp: 600 },
  { level: 5, title: 'Band 8 Strategist', minXp: 950 },
  { level: 6, title: 'IELTS Laureate', minXp: 1400 },
];

export function calculateXpLevel(totalXp: number): XpLevelInfo {
  const safeXp = Math.max(0, Math.round(totalXp));
  let current = LEVEL_THRESHOLDS[0];
  let next = LEVEL_THRESHOLDS[1];

  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (safeXp >= LEVEL_THRESHOLDS[i].minXp) {
      current = LEVEL_THRESHOLDS[i];
      next = LEVEL_THRESHOLDS[i + 1] ?? {
        level: current.level + 1,
        title: current.title,
        minXp: current.minXp + 500,
      };
    }
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const gainedInLevel = Math.max(0, safeXp - current.minXp);
  const progressPercent = Math.min(100, Math.round((gainedInLevel / span) * 100));
  const xpToNext = Math.max(0, next.minXp - safeXp);

  return {
    level: current.level,
    title: current.title,
    currentXp: safeXp,
    levelStartXp: current.minXp,
    nextLevelXp: next.minXp,
    progressPercent,
    xpToNext,
  };
}

export function evaluateAchievements(progress: UserProgress): AchievementBadge[] {
  const completedList = Object.values(progress.completedLessons);
  const completedCount = completedList.length;
  const listeningCompleted = completedList.filter((l) => l.skill === 'listening').length;
  const uniqueSkillsCovered = new Set<IeltsSkill>(completedList.map((l) => l.skill)).size;
  const projected = computeProjectedBands(progress);
  const bestMockBand = progress.mockAttempts.reduce((max, m) => Math.max(max, m.overallBand), 0);
  const peakBand = Math.max(projected.measuredSkills.length === 4 ? projected.bands.overall : 0, bestMockBand);

  const raw: Omit<AchievementBadge, 'unlocked' | 'progressPercent'>[] = [
    {
      id: 'first-lesson',
      title: 'First Spark',
      description: 'Complete your first IELTS drill on the learning path.',
      category: 'mastery',
      iconKey: 'star',
      currentValue: Math.min(1, completedCount),
      targetValue: 1,
      xpBonus: 20,
    },
    {
      id: 'streak-3',
      title: '3-Day Flame',
      description: 'Study consistently for 3 consecutive days.',
      category: 'streak',
      iconKey: 'flame',
      currentValue: Math.min(3, Math.max(progress.streakDays, progress.longestStreak)),
      targetValue: 3,
      xpBonus: 30,
    },
    {
      id: 'streak-7',
      title: 'Week Warrior',
      description: 'Maintain an unbroken 7-day IELTS study streak.',
      category: 'streak',
      iconKey: 'flame',
      currentValue: Math.min(7, Math.max(progress.streakDays, progress.longestStreak)),
      targetValue: 7,
      xpBonus: 75,
    },
    {
      id: 'daily-quest',
      title: 'Daily Quest Champion',
      description: `Reach your ${progress.dailyXpGoal} XP daily study goal in one day.`,
      category: 'xp',
      iconKey: 'zap',
      currentValue: Math.min(progress.dailyXpGoal, progress.todayXp),
      targetValue: progress.dailyXpGoal,
      xpBonus: 25,
    },
    {
      id: 'sharp-listener',
      title: 'Sharp Listener',
      description: 'Master 2 Listening Precision lessons.',
      category: 'mastery',
      iconKey: 'headphones',
      currentValue: Math.min(2, listeningCompleted),
      targetValue: 2,
      xpBonus: 35,
    },
    {
      id: 'speaking-voice',
      title: 'Voice of Fluency',
      description: 'Complete 2 evaluated turns in the Speaking Studio.',
      category: 'speaking',
      iconKey: 'mic',
      currentValue: Math.min(2, progress.speakingSessions.length),
      targetValue: 2,
      xpBonus: 40,
    },
    {
      id: 'band-7-calibrator',
      title: 'Band 7+ Calibrator',
      description: 'Reach a Projected Band or Mock Score of 7.0 or higher.',
      category: 'mastery',
      iconKey: 'trophy',
      currentValue: Number(Math.min(7.0, peakBand).toFixed(1)),
      targetValue: 7.0,
      xpBonus: 50,
    },
    {
      id: 'all-rounder',
      title: 'All-Rounder Scholar',
      description: 'Complete lessons across all 4 IELTS skills (L, R, W, S).',
      category: 'mastery',
      iconKey: 'compass',
      currentValue: uniqueSkillsCovered,
      targetValue: 4,
      xpBonus: 60,
    },
  ];

  return raw.map((item) => {
    const unlocked = item.currentValue >= item.targetValue;
    const progressPercent = Math.min(
      100,
      Math.round((item.currentValue / Math.max(1, item.targetValue)) * 100)
    );
    return {
      ...item,
      unlocked,
      progressPercent,
    };
  });
}

export function getNewlyUnlockedBadges(
  previous: UserProgress,
  next: UserProgress
): AchievementBadge[] {
  const prevUnlocked = new Set(
    evaluateAchievements(previous)
      .filter((b) => b.unlocked)
      .map((b) => b.id)
  );
  return evaluateAchievements(next).filter((b) => b.unlocked && !prevUnlocked.has(b.id));
}
