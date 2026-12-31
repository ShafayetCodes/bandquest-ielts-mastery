import type { UserProgress } from '../types/ielts';
import { refreshStudyDay } from '../utils/ieltsScoring';

const STORAGE_KEY = 'bandquest_ielts_progress_v1';

// Never mix practice examples into a real learner's results.
export function createStarterProgress(): UserProgress {
  return {
    targetBand: 7.5,
    streakDays: 0,
    longestStreak: 0,
    streakFreezes: 1,
    xp: 0,
    todayXp: 0,
    dailyXpGoal: 50,
    hearts: 5,
    maxHearts: 5,
    lastStudyDate: '',
    activeDates: [],
    completedLessons: {},
    mockAttempts: [],
    speakingSessions: [],
    subSkillStats: {},
  };
}

export function loadLocalProgress(): UserProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? parseImportedProgressJson(raw) : createStarterProgress();
  } catch {
    return createStarterProgress();
  }
}

export function saveLocalProgress(progress: UserProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function exportProgressJson(progress: UserProgress): string {
  return JSON.stringify(
    {
      app: 'BandQuest IELTS',
      version: 1,
      exportedAt: new Date().toISOString(),
      progress,
    },
    null,
    2
  );
}

export function parseImportedProgressJson(rawJson: string): UserProgress {
  const parsed = JSON.parse(rawJson);
  const candidate = parsed?.progress ?? parsed;
  if (
    !candidate ||
    typeof candidate.xp !== 'number' ||
    typeof candidate.streakDays !== 'number' ||
    typeof candidate.targetBand !== 'number' ||
    !candidate.completedLessons ||
    typeof candidate.completedLessons !== 'object' ||
    Array.isArray(candidate.completedLessons) ||
    ['mockAttempts', 'speakingSessions', 'activeDates'].some(
      (key) => key in candidate && !Array.isArray(candidate[key])
    )
  ) {
    throw new Error('Invalid BandQuest backup file format.');
  }
  return refreshStudyDay({
    ...createStarterProgress(),
    ...candidate,
    targetBand: Math.max(5, Math.min(9, Number(candidate.targetBand) || 7.5)),
    xp: Math.max(0, Math.round(Number(candidate.xp) || 0)),
    streakDays: Math.max(0, Math.round(Number(candidate.streakDays) || 0)),
  });
}
