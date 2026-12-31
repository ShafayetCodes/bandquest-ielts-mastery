import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LESSONS, IELTS_UNITS } from '../data/ieltsCurriculum';
import {
  createStarterProgress,
  exportProgressJson,
  parseImportedProgressJson,
} from '../services/localStorageService';
import { getTodayIsoDate, computeProjectedBands, updateDailyStreak, refreshStudyDay } from './ieltsScoring';
import { evaluateAchievements } from './achievements';
import { nextLessonIn, tileOrder } from './lessonPath';

function attempt(index: number, accuracy = 75) {
  const { id, skill, subSkillTag } = ALL_LESSONS[index];
  return {
    lessonId: id,
    skill,
    subSkill: subSkillTag,
    accuracy,
    xpEarned: 30,
    completedAt: getTodayIsoDate(),
  };
}

test('New learners have no simulated history, XP, badges or estimates', () => {
  const progress = createStarterProgress();
  assert.deepEqual([progress.xp, progress.streakDays, progress.todayXp], [0, 0, 0]);
  assert.deepEqual(progress.activeDates, []);
  assert.deepEqual(computeProjectedBands(progress).measuredSkills, []);
  assert.equal(
    evaluateAchievements(progress).some((b) => b.unlocked),
    false
  );
  assert.equal(nextLessonIn(ALL_LESSONS, progress.completedLessons).id, 'l-1');
});

test('The recommendation follows the selected skill and reviews the lowest score once complete', () => {
  const { lessons } = IELTS_UNITS[1];
  const { completedLessons: records } = createStarterProgress();
  assert.equal(nextLessonIn(lessons, records).id, 'r-1');
  records['r-1'] = attempt(3);
  assert.equal(nextLessonIn(lessons, records).id, 'r-2');
  records['r-2'] = attempt(4, 25);
  records['r-3'] = attempt(5, 100);
  assert.equal(nextLessonIn(lessons, records).id, 'r-2');
  assert.equal(nextLessonIn(ALL_LESSONS, records).id, 'l-1');
});

test('One estimate per measured skill is needed before an overall estimate', () => {
  const progress = createStarterProgress();
  for (const i of [0, 3, 6, 9]) {
    const result = attempt(i);
    progress.completedLessons[result.lessonId] = result;
    const report = computeProjectedBands(progress);
    assert.equal(report.measuredSkills.length, i / 3 + 1);
    assert.equal(report.bands.overall, i === 9 ? 7.5 : 0);
  }
});

test('JSON export and import preserve previous lessons, target, hearts, current XP and streak', () => {
  const p = updateDailyStreak(createStarterProgress(), getTodayIsoDate(), 40);
  p.completedLessons['l-1'] = attempt(0);
  p.targetBand = 9;
  p.hearts = 4;
  assert.deepEqual(parseImportedProgressJson(exportProgressJson(p)), p);
  assert.throws(() => parseImportedProgressJson(JSON.stringify({ ...p, completedLessons: null })));
});

test('Daily XP rolls over but a streak freeze can still protect the following day', () => {
  const p = updateDailyStreak(createStarterProgress(), '2026-12-31', 70);
  const tomorrow = refreshStudyDay(p, '2027-01-01');
  assert.equal(tomorrow.todayXp, 0);
  assert.equal(tomorrow.xp, 70);
  assert.equal(updateDailyStreak(tomorrow, '2027-01-02', 20).streakDays, 2);
  assert.equal(refreshStudyDay(p, '2027-01-03').streakDays, 0);
});

test('All lesson answer keys are playable, shuffled tile banks preserve duplicates and matching pairs', () => {
  for (const lesson of ALL_LESSONS) {
    for (const q of lesson.questions) {
      if (q.options) assert.ok(q.options.includes(q.correctAnswer!), q.id);
      if (q.wordBank) {
        const displayed = tileOrder(q.wordBank.length).map((i) => q.wordBank![i]);
        assert.notDeepEqual(displayed, q.targetSentence, q.id);
        assert.deepEqual(displayed.sort(), [...q.targetSentence!].sort(), q.id);
      }
      if (q.matchingPairs) {
        const order = tileOrder(q.matchingPairs.length);
        assert.deepEqual(
          [...order].sort((a, b) => a - b),
          q.matchingPairs.map((_, i) => i)
        );
      }
    }
  }
});
