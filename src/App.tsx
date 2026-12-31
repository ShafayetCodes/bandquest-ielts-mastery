import { useState, useEffect, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopNavBar } from './components/TopNavBar';
import { CompanionRail, DailyGoal } from './components/CompanionRail';
import { LearningPathView } from './components/LearningPathView';
import { LessonPlayerModal } from './components/LessonPlayerModal';
import { MockTestsView } from './components/MockTestsView';
import { SpeakingStudioView } from './components/SpeakingStudioView';
import { AnalyticsView } from './components/AnalyticsView';
import { BackupSyncModal } from './components/BackupSyncModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { getLessonById } from './data/ieltsCurriculum';
import type {
  IeltsSkill,
  MockAttemptRecord,
  NavTab,
  SpeakingSessionRecord,
  UserProgress,
} from './types/ielts';
import {
  analyzeStrengthsAndWeaknesses,
  computeProjectedBands,
  getTodayIsoDate,
  updateDailyStreak,
  refreshStudyDay,
} from './utils/ieltsScoring';
import { getNewlyUnlockedBadges, type AchievementBadge } from './utils/achievements';
import { createStarterProgress, loadLocalProgress, saveLocalProgress } from './services/localStorageService';
import { subscribeToAuth, type CompactCloudBackup } from './services/firebaseService';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('learn');
  const [progress, setProgress] = useState<UserProgress>(() => loadLocalProgress());
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [selectedSpeakingPromptId, setSelectedSpeakingPromptId] = useState<string | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [badgeToast, setBadgeToast] = useState<AchievementBadge | null>(null);

  const [showBadges, setShowBadges] = useState(false);

  const navigate = (tab: NavTab, badges = false) => {
    setActiveTab(tab);
    setShowBadges(badges);
    if (!badges) window.scrollTo({ top: 0, behavior: 'instant' });
  };

  useEffect(() => {
    if (!showBadges) return;
    document.getElementById('achievements-heading')?.scrollIntoView({ block: 'start' });
    setShowBadges(false);
  }, [showBadges]);

  useEffect(() => {
    const refresh = () => setProgress((prev) => refreshStudyDay(prev));
    window.addEventListener('focus', refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener('focus', refresh);
      window.clearInterval(interval);
    };
  }, []);

  const applyProgressWithAchievements = (updater: (prev: UserProgress) => UserProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      const newlyUnlocked = getNewlyUnlockedBadges(prev, next);
      if (newlyUnlocked.length > 0) {
        const bonusXp = newlyUnlocked.reduce((sum, b) => sum + b.xpBonus, 0);
        setBadgeToast(newlyUnlocked[0]);
        return {
          ...next,
          xp: next.xp + bonusXp,
          todayXp: next.todayXp + bonusXp,
        };
      }
      return next;
    });
  };

  useEffect(() => {
    saveLocalProgress(progress);
  }, [progress]);

  useEffect(() => {
    const unsub = subscribeToAuth((user) => setAuthUser(user));
    return unsub;
  }, []);

  const projected = useMemo(() => computeProjectedBands(progress), [progress]);
  const diagnosis = useMemo(() => analyzeStrengthsAndWeaknesses(progress), [progress]);
  const activeLesson = activeLessonId ? getLessonById(activeLessonId) : undefined;

  const handleChangeTargetBand = (band: number) => {
    setProgress((prev) => ({
      ...prev,
      targetBand: Math.max(5, Math.min(9, band)),
    }));
  };

  const handleLoseHeart = () => {
    setProgress((prev) => ({
      ...prev,
      hearts: Math.max(1, prev.hearts - 1),
    }));
  };

  const handleRefillHearts = () => {
    setProgress((prev) => ({
      ...prev,
      hearts: prev.maxHearts,
    }));
  };

  const handleCompleteLesson = (result: {
    lessonId: string;
    skill: IeltsSkill;
    subSkill: string;
    correctCount: number;
    totalCount: number;
    xpEarned: number;
  }) => {
    const today = getTodayIsoDate();
    const accuracy = Math.round((result.correctCount / Math.max(1, result.totalCount)) * 100);

    applyProgressWithAchievements((prev) => {
      const streaked = updateDailyStreak(prev, today, result.xpEarned);
      const prevSub = streaked.subSkillStats[result.subSkill] ?? {
        skill: result.skill,
        correct: 0,
        total: 0,
      };
      return {
        ...streaked,
        hearts: Math.min(streaked.maxHearts, streaked.hearts + 1),
        completedLessons: {
          ...streaked.completedLessons,
          [result.lessonId]: {
            lessonId: result.lessonId,
            skill: result.skill,
            subSkill: result.subSkill,
            accuracy: Math.max(accuracy, streaked.completedLessons[result.lessonId]?.accuracy ?? 0),
            xpEarned: result.xpEarned,
            completedAt: today,
          },
        },
        subSkillStats: {
          ...streaked.subSkillStats,
          [result.subSkill]: {
            skill: result.skill,
            correct: prevSub.correct + result.correctCount,
            total: prevSub.total + result.totalCount,
          },
        },
      };
    });
  };

  const handleRecordMockAttempt = (
    attempt: MockAttemptRecord,
    subSkillDeltas: Record<string, { skill: IeltsSkill; correct: number; total: number }>
  ) => {
    const today = getTodayIsoDate();
    applyProgressWithAchievements((prev) => {
      const streaked = updateDailyStreak(prev, today, 80);
      const nextSubStats = { ...streaked.subSkillStats };
      for (const [key, delta] of Object.entries(subSkillDeltas)) {
        const cur = nextSubStats[key] ?? { skill: delta.skill, correct: 0, total: 0 };
        nextSubStats[key] = {
          skill: delta.skill,
          correct: cur.correct + delta.correct,
          total: cur.total + delta.total,
        };
      }
      return {
        ...streaked,
        mockAttempts: [attempt, ...streaked.mockAttempts].slice(0, 25),
        subSkillStats: nextSubStats,
      };
    });
  };

  const handleSaveSpeakingSession = (session: SpeakingSessionRecord) => {
    const today = getTodayIsoDate();
    applyProgressWithAchievements((prev) => {
      const streaked = updateDailyStreak(prev, today, 45);
      const subKey =
        session.part === 'Part 1'
          ? 'Part 1 Natural Extending'
          : session.part === 'Part 2'
            ? 'Part 2 Long Turn Structure'
            : 'Part 3 Abstract Discussion';
      const cur = streaked.subSkillStats[subKey] ?? { skill: 'speaking' as const, correct: 0, total: 0 };
      const passed = session.evaluation.overallBand >= 6.5 ? 1 : 0;
      return {
        ...streaked,
        speakingSessions: [session, ...streaked.speakingSessions].slice(0, 25),
        subSkillStats: {
          ...streaked.subSkillStats,
          [subKey]: {
            skill: 'speaking',
            correct: cur.correct + passed,
            total: cur.total + 1,
          },
        },
      };
    });
  };

  const handleApplyCloudBackup = (backup: CompactCloudBackup) => {
    setProgress((prev) => {
      const mergedLessons = { ...prev.completedLessons };
      for (const lessonId of backup.completedLessonIds) {
        if (!mergedLessons[lessonId]) {
          const def = getLessonById(lessonId);
          if (def) {
            mergedLessons[lessonId] = {
              lessonId: def.id,
              skill: def.skill,
              subSkill: def.subSkillTag,
              accuracy: 80,
              xpEarned: def.xpReward,
              completedAt: backup.lastStudyDate,
            };
          }
        }
      }
      return {
        ...prev,
        targetBand: backup.targetBand,
        streakDays: Math.max(prev.streakDays, backup.streakDays),
        longestStreak: Math.max(prev.longestStreak, backup.longestStreak),
        xp: Math.max(prev.xp, backup.xp),
        dailyXpGoal: backup.dailyXpGoal,
        lastStudyDate: backup.lastStudyDate,
        completedLessons: mergedLessons,
      };
    });
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen text-slate-900">
        <div inert={!!activeLesson || backupOpen}>
          <TopNavBar
            activeTab={activeTab}
            onSelectTab={navigate}
            streak={progress.streakDays}
            hearts={progress.hearts}
            onOpenBackup={() => setBackupOpen(true)}
            signedInName={authUser?.displayName?.split(' ')[0] ?? null}
          />

          <div className="shell app-body">
            {(progress.mockAttempts.some((m) => m.id === 'seed-mock-1') ||
              progress.speakingSessions.some((m) => m.id === 'seed-sp-1')) &&
              activeTab === 'analytics' && (
                <p className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-950">
                  This device still includes sample results from an earlier version. You can export a backup
                  and start fresh in{' '}
                  <button className="underline font-bold" onClick={() => setBackupOpen(true)}>
                    Save &amp; sync
                  </button>
                  .
                </p>
              )}
            {badgeToast && (
              <div
                role="status"
                className="mb-6 bg-emerald-50 border border-emerald-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-emerald-800">
                    Achievement Unlocked · +{badgeToast.xpBonus} Bonus XP
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {badgeToast.title} —{' '}
                    <span className="font-normal text-slate-700">{badgeToast.description}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBadgeToast(null)}
                  className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline underline-offset-4"
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeTab === 'learn' && (
              <div className="phone-goal">
                <DailyGoal progress={progress} />
              </div>
            )}
            <div className="app-grid">
              <main key={activeTab} className="screen">
                {activeTab === 'learn' && (
                  <LearningPathView progress={progress} onStartLesson={(id) => setActiveLessonId(id)} />
                )}

                {activeTab === 'mocks' && (
                  <MockTestsView
                    mockAttempts={progress.mockAttempts}
                    onRecordMockAttempt={handleRecordMockAttempt}
                  />
                )}

                {activeTab === 'speaking' && (
                  <SpeakingStudioView
                    sessions={progress.speakingSessions}
                    initialPromptId={selectedSpeakingPromptId}
                    onSaveSession={handleSaveSpeakingSession}
                  />
                )}

                {activeTab === 'analytics' && (
                  <AnalyticsView
                    progress={progress}
                    projected={projected}
                    diagnosis={diagnosis}
                    onChangeTargetBand={handleChangeTargetBand}
                    onLaunchLesson={(id) => setActiveLessonId(id)}
                    onLaunchSpeaking={(promptId) => {
                      setSelectedSpeakingPromptId(promptId ?? null);
                      navigate('speaking');
                    }}
                  />
                )}
              </main>

              <div className="min-w-0">
                <CompanionRail
                  activeTab={activeTab}
                  progress={progress}
                  projected={projected}
                  diagnosis={diagnosis}
                  onChangeTargetBand={handleChangeTargetBand}
                  onLaunchLesson={(id) => setActiveLessonId(id)}
                  onRefillHearts={handleRefillHearts}
                  onOpenAnalytics={(badges) => navigate('analytics', badges)}
                />
              </div>
            </div>
          </div>
        </div>

        {activeLesson && (
          <LessonPlayerModal
            key={activeLesson.id}
            lesson={activeLesson}
            hearts={progress.hearts}
            onLoseHeart={handleLoseHeart}
            onComplete={handleCompleteLesson}
            onClose={() => setActiveLessonId(null)}
          />
        )}

        {backupOpen && (
          <BackupSyncModal
            progress={progress}
            user={authUser}
            onImportProgress={(next) => setProgress(next)}
            onApplyCloudBackup={handleApplyCloudBackup}
            onResetProgress={() => setProgress(createStarterProgress())}
            onClose={() => setBackupOpen(false)}
          />
        )}

        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
