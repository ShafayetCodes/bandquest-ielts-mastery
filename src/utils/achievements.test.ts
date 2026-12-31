import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateXpLevel,
  evaluateAchievements,
  getNewlyUnlockedBadges,
} from './achievements';
import type { UserProgress } from '../types/ielts';

function makeProgress(overrides: Partial<UserProgress> = {}): UserProgress {
  return {
    targetBand: 7.5,
    streakDays: 2,
    longestStreak: 2,
    streakFreezes: 1,
    xp: 120,
    todayXp: 20,
    dailyXpGoal: 50,
    hearts: 5,
    maxHearts: 5,
    lastStudyDate: '2026-12-31',
    activeDates: ['2026-12-30', '2026-12-31'],
    completedLessons: {},
    mockAttempts: [],
    speakingSessions: [],
    subSkillStats: {},
    ...overrides,
  };
}

test('calculateXpLevel advances Scholar tiers accurately across XP thresholds', () => {
  const lvl1 = calculateXpLevel(75);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.title, 'Band Seeker');
  assert.equal(lvl1.progressPercent, 50);

  const lvl3 = calculateXpLevel(400);
  assert.equal(lvl3.level, 3);
  assert.equal(lvl3.title, 'Band 7 Contender');
  assert.equal(lvl3.xpToNext, 200);
});

test('evaluateAchievements and getNewlyUnlockedBadges detect newly earned badges accurately', () => {
  const before = makeProgress();
  const badgesBefore = evaluateAchievements(before);
  assert.equal(badgesBefore.filter((b) => b.unlocked).length, 0);

  const after = makeProgress({
    streakDays: 3,
    longestStreak: 3,
    todayXp: 65,
    xp: 185,
    completedLessons: {
      'l-1': {
        lessonId: 'l-1',
        skill: 'listening',
        subSkill: 'Form & Detail Listening',
        accuracy: 90,
        xpEarned: 40,
        completedAt: '2026-12-31',
      },
    },
  });

  const newlyUnlocked = getNewlyUnlockedBadges(before, after);
  const ids = newlyUnlocked.map((b) => b.id);
  assert.ok(ids.includes('first-lesson'));
  assert.ok(ids.includes('streak-3'));
  assert.ok(ids.includes('daily-quest'));
  assert.ok(!ids.includes('streak-7'));
});
