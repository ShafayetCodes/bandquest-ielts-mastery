import test from 'node:test';
import assert from 'node:assert/strict';
import {
  roundIeltsBand,
  calculateOverallBand,
  computeProjectedBands,
  analyzeStrengthsAndWeaknesses,
  updateDailyStreak,
  evaluateSpeakingOffline,
  evaluateWritingOffline,
} from './ieltsScoring';
import type { UserProgress } from '../types/ielts';

function makeBaseProgress(): UserProgress {
  return {
    targetBand: 7.5,
    streakDays: 4,
    longestStreak: 6,
    streakFreezes: 1,
    xp: 280,
    todayXp: 20,
    dailyXpGoal: 50,
    hearts: 5,
    maxHearts: 5,
    lastStudyDate: '2026-12-30',
    activeDates: ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'],
    completedLessons: {
      'l-1': {
        lessonId: 'l-1',
        skill: 'listening',
        subSkill: 'Form & Detail Listening',
        accuracy: 85,
        xpEarned: 40,
        completedAt: '2026-12-29',
      },
      'r-1': {
        lessonId: 'r-1',
        skill: 'reading',
        subSkill: 'True / False / Not Given',
        accuracy: 50,
        xpEarned: 35,
        completedAt: '2026-12-30',
      },
    },
    mockAttempts: [
      {
        id: 'm1',
        mockId: 'mock-full-1',
        title: 'Baseline Diagnostic',
        mode: 'full',
        dateIso: '2026-12-28',
        overallBand: 6.5,
        sectionBands: { listening: 7.0, reading: 6.0, writing: 6.5, speaking: 6.5 },
        accuracyPercent: 68,
        subSkillScores: {},
        notes: 'Initial benchmark',
      },
    ],
    speakingSessions: [],
    subSkillStats: {
      'Form & Detail Listening': { skill: 'listening', correct: 9, total: 10 },
      'True / False / Not Given': { skill: 'reading', correct: 2, total: 5 },
      'Cohesion & Linking': { skill: 'writing', correct: 4, total: 5 },
    },
  };
}

test('official IELTS band rounding adheres to 0.25 -> 0.5 and 0.75 -> +1.0', () => {
  assert.equal(roundIeltsBand(6.25), 6.5);
  assert.equal(roundIeltsBand(6.75), 7.0);
  assert.equal(roundIeltsBand(6.125), 6.0);
  assert.equal(roundIeltsBand(6.625), 6.5);
  assert.equal(calculateOverallBand({ listening: 7.0, reading: 6.5, writing: 6.5, speaking: 7.0 }), 7.0);
  assert.equal(calculateOverallBand({ listening: 6.5, reading: 6.5, writing: 6.0, speaking: 6.0 }), 6.5);
});

test('daily streak increments on consecutive day, uses streak freeze on 1 missed day, and resets on 2+ missed days', () => {
  const base = makeBaseProgress();

  // Same day: accumulates todayXp without double-incrementing streak
  const sameDay = updateDailyStreak(base, '2026-12-30', 30);
  assert.equal(sameDay.streakDays, 4);
  assert.equal(sameDay.todayXp, 50);
  assert.equal(sameDay.xp, 310);

  // Consecutive next day
  const nextDay = updateDailyStreak(base, '2026-12-31', 40);
  assert.equal(nextDay.streakDays, 5);
  assert.equal(nextDay.todayXp, 40);

  // Missed 1 day with 1 freeze available -> streak preserved & incremented, freeze spent
  const freezeDay = updateDailyStreak(base, '2027-01-01', 40);
  assert.equal(freezeDay.streakDays, 5);
  assert.equal(freezeDay.streakFreezes, 0);

  // Missed 3 days -> resets to 1
  const resetDay = updateDailyStreak(base, '2027-01-03', 40);
  assert.equal(resetDay.streakDays, 1);
});

test('projected band score and strength/weakness diagnosis rank lowest accuracy first', () => {
  const base = makeBaseProgress();
  const report = computeProjectedBands(base);
  assert.ok(report.bands.overall >= 6.0 && report.bands.overall <= 7.5);
  assert.equal(report.targetBand, 7.5);

  const diagnosis = analyzeStrengthsAndWeaknesses(base);
  assert.equal(diagnosis.weaknesses[0].subSkill, 'True / False / Not Given');
  assert.equal(diagnosis.strengths[0].subSkill, 'Form & Detail Listening');
  assert.equal(diagnosis.priorityAction.lessonId, 'r-1');
});

test('offline speaking and writing evaluators produce valid IELTS 0.5-increment bands and metrics', () => {
  const sp = evaluateSpeakingOffline(
    'One memorable community project I joined was restoring an urban wetland park. Although it initially seemed challenging, we collaborated with environmental scientists and local volunteers. Consequently, the neighborhood gained a sustainable green corridor that improved biodiversity and brought residents together.',
    22,
    ['community', 'sustainable', 'biodiversity', 'collaborated'],
    'Model Band 8.5 sample',
    'How can governments encourage young people to volunteer?'
  );
  assert.ok(sp.overallBand >= 6.0 && sp.overallBand <= 9.0);
  assert.equal(sp.overallBand * 2, Math.round(sp.overallBand * 2));
  assert.equal(sp.fillerCount, 0);
  assert.equal(sp.source, 'offline');

  const wr = evaluateWritingOffline(
    'Remote work has fundamentally transformed modern metropolitan economies. Although commuting once defined daily professional life, digital collaboration tools now allow specialists to contribute from anywhere.\n\nOn the one hand, flexible schedules reduce urban congestion and lower carbon emissions significantly. Furthermore, employees often report higher productivity when they can balance family obligations with focused work blocks.\n\nHowever, prolonged isolation may erode spontaneous mentorship and organizational cohesion. Consequently, hybrid arrangements represent the most sustainable compromise for both employers and municipalities.',
    80,
    ['remote', 'commuting', 'productivity', 'hybrid', 'sustainable'],
    'Model Band 8.5 excerpt'
  );
  assert.ok(wr.overallBand >= 6.0 && wr.overallBand <= 9.0);
  assert.equal(wr.source, 'offline');
  assert.ok(wr.wordCount >= 75);
});
