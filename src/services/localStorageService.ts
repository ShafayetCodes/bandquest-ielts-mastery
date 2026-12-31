import type { UserProgress } from '../types/ielts';
import { getTodayIsoDate } from '../utils/ieltsScoring';

const STORAGE_KEY = 'bandquest_ielts_progress_v1';

function buildRelativeIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayIsoDate(d);
}

export function createStarterProgress(): UserProgress {
  const today = getTodayIsoDate();
  const d1 = buildRelativeIso(1);
  const d2 = buildRelativeIso(2);
  const d3 = buildRelativeIso(3);

  return {
    targetBand: 7.5,
    streakDays: 4,
    longestStreak: 6,
    streakFreezes: 1,
    xp: 265,
    todayXp: 20,
    dailyXpGoal: 50,
    hearts: 5,
    maxHearts: 5,
    lastStudyDate: d1,
    activeDates: [d3, d2, d1, today],
    completedLessons: {
      'l-1': {
        lessonId: 'l-1',
        skill: 'listening',
        subSkill: 'Form & Detail Listening',
        accuracy: 85,
        xpEarned: 40,
        completedAt: d2,
      },
      'r-1': {
        lessonId: 'r-1',
        skill: 'reading',
        subSkill: 'True / False / Not Given',
        accuracy: 58,
        xpEarned: 35,
        completedAt: d1,
      },
      'w-1': {
        lessonId: 'w-1',
        skill: 'writing',
        subSkill: 'Data Trends & Overviews',
        accuracy: 78,
        xpEarned: 45,
        completedAt: d1,
      },
    },
    mockAttempts: [
      {
        id: 'seed-mock-1',
        mockId: 'mock-full-academic',
        title: 'Baseline Diagnostic Mini-Mock',
        mode: 'full',
        dateIso: d3,
        overallBand: 6.5,
        sectionBands: {
          listening: 7.0,
          reading: 6.0,
          writing: 6.5,
          speaking: 6.5,
        },
        accuracyPercent: 67,
        subSkillScores: {
          'Form & Detail Listening': 85,
          'True / False / Not Given': 50,
          'Task 2 Argument Structure': 68,
        },
        notes: 'Strong listening detail; watch True/False vs Not Given distinctions and Part 2 elaboration.',
      },
    ],
    speakingSessions: [
      {
        id: 'seed-sp-1',
        promptId: 'sp-p1-1',
        part: 'Part 1',
        topic: 'Daily Routines & Focus',
        dateIso: d2,
        durationSec: 34,
        transcript:
          'I usually study early in the morning because my apartment is quiet and I can concentrate better. However, sometimes I feel a bit distracted by messages, so I put my phone in another room for an hour.',
        evaluation: {
          overallBand: 6.5,
          fluencyCoherence: 6.5,
          lexicalResource: 6.5,
          grammaticalRange: 6.5,
          pronunciationDelivery: 7.0,
          wordsPerMinute: 122,
          wordCount: 37,
          fillerCount: 0,
          lexicalDiversity: 0.78,
          strengths: [
            'Steady natural delivery pace at 122 WPM.',
            'Clean delivery with zero hesitation fillers detected.',
          ],
          improvements: [
            'Extend with one specific personal comparison ("whereas back in college...") to lift Fluency to Band 7.5.',
            'Incorporate richer academic collocations like "peak concentration" or "deliberately unplug".',
          ],
          upgradedSample:
            'My most productive window is definitely the first hour after waking up, when my concentration peaks before notifications start pouring in.',
          examinerFollowUp: 'Do you think people rely too heavily on productivity apps nowadays?',
          source: 'offline',
        },
      },
    ],
    subSkillStats: {
      'Form & Detail Listening': { skill: 'listening', correct: 8, total: 9 },
      'True / False / Not Given': { skill: 'reading', correct: 3, total: 6 },
      'Academic Paraphrase': { skill: 'reading', correct: 5, total: 7 },
      'Data Trends & Overviews': { skill: 'writing', correct: 4, total: 5 },
      'Task 2 Argument Structure': { skill: 'writing', correct: 3, total: 5 },
      'Part 1 Natural Extending': { skill: 'speaking', correct: 4, total: 5 },
    },
  };
}

export function loadLocalProgress(): UserProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const starter = createStarterProgress();
      saveLocalProgress(starter);
      return starter;
    }
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    if (!parsed || typeof parsed.xp !== 'number' || !parsed.completedLessons) {
      const starter = createStarterProgress();
      saveLocalProgress(starter);
      return starter;
    }
    return {
      ...createStarterProgress(),
      ...parsed,
    };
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
    typeof candidate.completedLessons !== 'object'
  ) {
    throw new Error('Invalid BandQuest backup file format.');
  }
  return {
    ...createStarterProgress(),
    ...candidate,
    targetBand: Math.max(5, Math.min(9, Number(candidate.targetBand) || 7.5)),
    xp: Math.max(0, Math.round(Number(candidate.xp) || 0)),
    streakDays: Math.max(0, Math.round(Number(candidate.streakDays) || 0)),
  };
}
