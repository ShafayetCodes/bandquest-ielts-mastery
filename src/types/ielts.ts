export type IeltsSkill = 'listening' | 'reading' | 'writing' | 'speaking';

export type NavTab = 'learn' | 'mocks' | 'speaking' | 'analytics';

export type QuestionFormat =
  | 'mcq'
  | 'tfng'
  | 'wordbank'
  | 'matching'
  | 'listening_mcq'
  | 'writing_micro';

export interface SkillBands {
  listening: number;
  reading: number;
  writing: number;
  speaking: number;
  overall: number;
}

export interface MatchingPair {
  id: string;
  left: string;
  right: string;
}

export interface LessonQuestion {
  id: string;
  format: QuestionFormat;
  subSkill: string;
  prompt: string;
  passage?: string;
  audioScript?: string;
  audioSpeaker?: string;
  options?: string[];
  correctAnswer?: string;
  wordBank?: string[];
  targetSentence?: string[];
  matchingPairs?: MatchingPair[];
  sampleBand8?: string;
  keywords?: string[];
  explanation: string;
  bandTip: string;
}

export interface IeltsLesson {
  id: string;
  unitId: string;
  skill: IeltsSkill;
  order: number;
  title: string;
  subtitle: string;
  subSkillTag: string;
  targetBandRange: string;
  estimatedMinutes: number;
  xpReward: number;
  questions: LessonQuestion[];
}

export interface IeltsUnit {
  id: string;
  skill: IeltsSkill;
  unitNumber: number;
  title: string;
  description: string;
  accentHex: string;
  lessons: IeltsLesson[];
}

export interface MockQuestion {
  id: string;
  skill: IeltsSkill;
  subSkill: string;
  prompt: string;
  passage?: string;
  audioScript?: string;
  options?: string[];
  correctAnswer?: string;
  isWritingTask?: boolean;
  minWords?: number;
  keywords?: string[];
  isSpeakingTask?: boolean;
  cueBullets?: string[];
  explanation: string;
}

export interface IeltsMockTest {
  id: string;
  title: string;
  subtitle: string;
  mode: 'full' | IeltsSkill;
  durationMinutes: number;
  questionCount: number;
  difficultyLabel: string;
  questions: MockQuestion[];
}

export interface SpeakingPrompt {
  id: string;
  part: 'Part 1' | 'Part 2' | 'Part 3';
  topic: string;
  question: string;
  cueBullets?: string[];
  prepSeconds: number;
  speakSeconds: number;
  targetKeywords: string[];
  modelBand85: string;
  followUpQuestion: string;
  subSkill: string;
}

export interface SpeakingEvaluation {
  overallBand: number;
  fluencyCoherence: number;
  lexicalResource: number;
  grammaticalRange: number;
  pronunciationDelivery: number;
  wordsPerMinute: number;
  wordCount: number;
  fillerCount: number;
  lexicalDiversity: number;
  strengths: string[];
  improvements: string[];
  upgradedSample: string;
  examinerFollowUp: string;
  source: 'offline' | 'ai';
}

export interface WritingEvaluation {
  overallBand: number;
  taskResponse: number;
  coherenceCohesion: number;
  lexicalResource: number;
  grammaticalRange: number;
  wordCount: number;
  strengths: string[];
  improvements: string[];
  upgradedExcerpt: string;
  source: 'offline' | 'ai';
}

export interface LessonCompletionRecord {
  lessonId: string;
  skill: IeltsSkill;
  subSkill: string;
  accuracy: number;
  xpEarned: number;
  completedAt: string;
}

export interface MockAttemptRecord {
  id: string;
  mockId: string;
  title: string;
  mode: 'full' | IeltsSkill;
  dateIso: string;
  overallBand: number;
  sectionBands: Partial<Record<IeltsSkill, number>>;
  accuracyPercent: number;
  subSkillScores: Record<string, number>;
  notes: string;
}

export interface SpeakingSessionRecord {
  id: string;
  promptId: string;
  part: 'Part 1' | 'Part 2' | 'Part 3';
  topic: string;
  dateIso: string;
  transcript: string;
  durationSec: number;
  evaluation: SpeakingEvaluation;
}

export interface UserProgress {
  targetBand: number;
  streakDays: number;
  longestStreak: number;
  streakFreezes: number;
  xp: number;
  todayXp: number;
  dailyXpGoal: number;
  hearts: number;
  maxHearts: number;
  lastStudyDate: string;
  activeDates: string[];
  completedLessons: Record<string, LessonCompletionRecord>;
  mockAttempts: MockAttemptRecord[];
  speakingSessions: SpeakingSessionRecord[];
  subSkillStats: Record<string, { skill: IeltsSkill; correct: number; total: number }>;
}

export interface ProjectedScoreReport {
  bands: SkillBands;
  measuredSkills: IeltsSkill[];
  targetBand: number;
  gapToTarget: number;
  confidencePercent: number;
  readinessLabel: string;
}

export interface SubSkillInsight {
  subSkill: string;
  skill: IeltsSkill;
  estimatedBand: number;
  accuracyPercent: number;
  sampleCount: number;
  recommendedLessonId: string;
  recommendedSpeakingId?: string;
  suggestion: string;
}

export interface SkillDiagnosis {
  strengths: SubSkillInsight[];
  weaknesses: SubSkillInsight[];
  allSubSkills: SubSkillInsight[];
  priorityAction: {
    headline: string;
    detail: string;
    skill: IeltsSkill;
    lessonId: string;
  };
}

export interface AiCoachingPlan {
  headline: string;
  weeklyFocus: string;
  actionSteps: {
    title: string;
    skill: string;
    routine: string;
    expectedGain: string;
  }[];
}
