import type {
  IeltsSkill,
  ProjectedScoreReport,
  SkillBands,
  SkillDiagnosis,
  SpeakingEvaluation,
  SubSkillInsight,
  UserProgress,
  WritingEvaluation,
} from '../types/ielts';

const ACADEMIC_CONNECTORS = [
  'however',
  'furthermore',
  'moreover',
  'consequently',
  'nevertheless',
  'although',
  'whereas',
  'therefore',
  'specifically',
  'for instance',
  'in contrast',
  'as a result',
  'on the other hand',
  'in addition',
  'ultimately',
  'notably',
  'despite',
  'while',
  'because',
];

const FILLER_WORDS = ['um', 'uh', 'umm', 'uhh', 'like', 'basically', 'literally', 'actually', 'you know', 'sort of', 'kind of'];

const SUBSKILL_RECOMMENDATION_MAP: Record<
  string,
  { lessonId: string; speakingId?: string; suggestion: string }
> = {
  'Form & Detail Listening': {
    lessonId: 'l-1',
    suggestion: 'Predict the part of speech (number, postcode, date) before the audio starts and watch for speaker self-corrections.',
  },
  'Signposting & Directions': {
    lessonId: 'l-2',
    suggestion: 'Track spatial transitions like "just beyond", "opposite", and "turn immediately left" while anchoring on fixed landmarks.',
  },
  'Academic Lecture Notes': {
    lessonId: 'l-3',
    suggestion: 'Listen for contrast markers ("yet", "conversely") that signal exam-tested cause-and-effect findings.',
  },
  'True / False / Not Given': {
    lessonId: 'r-1',
    suggestion: 'Distinguish contradiction (False) from missing information (Not Given)—never bring outside knowledge into the passage.',
  },
  'Matching Headings': {
    lessonId: 'r-2',
    suggestion: 'Read the topic sentence and concluding sentence of each paragraph first to capture the macro theme over minor examples.',
  },
  'Academic Paraphrase': {
    lessonId: 'r-3',
    suggestion: 'Map question stems to synonyms in the text (e.g., "declined sharply" -> "plummeted") rather than hunting identical keywords.',
  },
  'Data Trends & Overviews': {
    lessonId: 'w-1',
    suggestion: 'Always write a dedicated 2-sentence Overview summarizing the highest, lowest, and biggest change without listing every number.',
  },
  'Cohesion & Linking': {
    lessonId: 'w-2',
    suggestion: 'Replace repetitive "and/but/so" connectors with precise academic linkers ("whereas", "consequently", "notwithstanding").',
  },
  'Task 2 Argument Structure': {
    lessonId: 'w-3',
    suggestion: 'Anchor every body paragraph with a clear claim, concrete explanation, real-world example, and direct link back to your thesis.',
  },
  'Part 1 Natural Extending': {
    lessonId: 's-1',
    speakingId: 'sp-p1-1',
    suggestion: 'Use the Answer + Reason + Mini-Example pattern so every Part 1 answer lasts 3–4 natural sentences.',
  },
  'Part 2 Long Turn Structure': {
    lessonId: 's-2',
    speakingId: 'sp-p2-1',
    suggestion: 'Spend 15 seconds per bullet point on the cue card, then add a reflection on why the experience mattered to reach the full 2 minutes.',
  },
  'Part 3 Abstract Discussion': {
    lessonId: 's-3',
    speakingId: 'sp-p3-1',
    suggestion: 'Frame abstract answers with hedging and perspective shifts ("From an economic standpoint...", "In the long run...").',
  },
};

/**
 * Official IELTS rounding rule:
 * Averages ending in .25 round UP to .5; averages ending in .75 round UP to the next whole band.
 */
export function roundIeltsBand(raw: number): number {
  const clamped = Math.max(0, Math.min(9, raw));
  return Math.round(clamped * 2) / 2;
}

export function calculateOverallBand(scores: Omit<SkillBands, 'overall'>): number {
  const avg = (scores.listening + scores.reading + scores.writing + scores.speaking) / 4;
  return roundIeltsBand(avg);
}

/**
 * Converts a percentage accuracy (0-100) from IELTS academic tasks into an equivalent IELTS Band (4.0-9.0).
 */
export function accuracyToBand(accuracyPercent: number): number {
  const pct = Math.max(0, Math.min(100, accuracyPercent));
  if (pct >= 95) return 9.0;
  if (pct >= 88) return 8.5;
  if (pct >= 80) return 8.0;
  if (pct >= 72) return 7.5;
  if (pct >= 64) return 7.0;
  if (pct >= 55) return 6.5;
  if (pct >= 46) return 6.0;
  if (pct >= 36) return 5.5;
  if (pct >= 25) return 5.0;
  return 4.5;
}

export function computeProjectedBands(progress: UserProgress): ProjectedScoreReport {
  const skills: IeltsSkill[] = ['listening', 'reading', 'writing', 'speaking'];
  const computed: Record<IeltsSkill, number> = {
    listening: 0,
    reading: 0,
    writing: 0,
    speaking: 0,
  };

  const measuredSkills: IeltsSkill[] = [];
  let evidencePoints = 0;

  for (const skill of skills) {
    const lessonScores = Object.values(progress.completedLessons)
      .filter((l) => l.skill === skill)
      .map((l) => accuracyToBand(l.accuracy));

    const mockScores = progress.mockAttempts
      .map((m) => m.sectionBands[skill])
      .filter((b): b is number => typeof b === 'number' && b > 0);

    const speakingScores =
      skill === 'speaking'
        ? progress.speakingSessions.map((s) => s.evaluation.overallBand)
        : [];

    evidencePoints += lessonScores.length + mockScores.length * 2 + speakingScores.length * 2;

    // Weight mock tests & speaking studio higher than bite-sized lessons
    let weightedSum = 0;
    let totalWeight = 0;

    for (const s of lessonScores) {
      weightedSum += s * 1.0;
      totalWeight += 1.0;
    }
    for (const m of mockScores) {
      weightedSum += m * 2.5;
      totalWeight += 2.5;
    }
    for (const sp of speakingScores) {
      weightedSum += sp * 2.0;
      totalWeight += 2.0;
    }

    if (totalWeight > 0) {
      measuredSkills.push(skill);
      computed[skill] = roundIeltsBand(weightedSum / totalWeight);
    }
  }

  // A zero is a missing measurement in the numeric cloud backup format.
  // A partial result is never an overall IELTS estimate.
  const isComplete = measuredSkills.length === skills.length;
  const overall = isComplete ? calculateOverallBand(computed) : 0;
  const gapToTarget = Number(Math.max(0, progress.targetBand - overall).toFixed(1));
  const confidencePercent = isComplete ? Math.min(96, Math.round(35 + evidencePoints * 6.5)) : 0;

  let readinessLabel = 'Building skills';
  if (!isComplete) {
    readinessLabel = 'Practise all four skills';
  } else if (overall >= progress.targetBand) {
    readinessLabel = 'At your target';
  } else if (gapToTarget <= 0.5) {
    readinessLabel = 'Close to your target';
  } else if (gapToTarget <= 1.0) {
    readinessLabel = 'Within one band';
  }

  return {
    measuredSkills,
    bands: {
      ...computed,
      overall,
    },
    targetBand: progress.targetBand,
    gapToTarget,
    confidencePercent,
    readinessLabel,
  };
}

export function analyzeStrengthsAndWeaknesses(progress: UserProgress): SkillDiagnosis {
  const insights: SubSkillInsight[] = [];

  for (const [subSkill, stats] of Object.entries(progress.subSkillStats)) {
    if (stats.total <= 0) continue;
    const accuracyPercent = Math.round((stats.correct / stats.total) * 100);
    const estimatedBand = accuracyToBand(accuracyPercent);
    const meta = SUBSKILL_RECOMMENDATION_MAP[subSkill] ?? {
      lessonId: 'r-1',
      suggestion: 'Practice timed drills in this criterion and review every incorrect explanation.',
    };

    insights.push({
      subSkill,
      skill: stats.skill,
      estimatedBand,
      accuracyPercent,
      sampleCount: stats.total,
      recommendedLessonId: meta.lessonId,
      recommendedSpeakingId: meta.speakingId,
      suggestion: meta.suggestion,
    });
  }

  // Incorporate latest speaking rubric criteria if user has speaking sessions
  if (progress.speakingSessions.length > 0) {
    const latest = progress.speakingSessions[0].evaluation;
    const speakingCriteria: { name: string; band: number; lessonId: string; tip: string }[] = [
      {
        name: 'Speaking Fluency & Pacing',
        band: latest.fluencyCoherence,
        lessonId: 's-2',
        tip:
          latest.fillerCount > 2
            ? `Trim filler words (detected ${latest.fillerCount} in your last response) by pausing silently for 0.5s before cohesive signposts.`
            : 'Maintain smooth rhythm while using explicit discourse markers ("What struck me most was...").',
      },
      {
        name: 'Speaking Lexical Precision',
        band: latest.lexicalResource,
        lessonId: 's-3',
        tip: 'Swap general adjectives ("good", "big", "nice") for topic-specific collocations ("transformative", "substantial", "rewarding").',
      },
    ];

    for (const c of speakingCriteria) {
      insights.push({
        subSkill: c.name,
        skill: 'speaking',
        estimatedBand: c.band,
        accuracyPercent: Math.min(100, Math.round((c.band / 9) * 100)),
        sampleCount: progress.speakingSessions.length,
        recommendedLessonId: c.lessonId,
        recommendedSpeakingId: 'sp-p2-1',
        suggestion: c.tip,
      });
    }
  }

  const sortedAsc = [...insights].sort(
    (a, b) => a.estimatedBand - b.estimatedBand || a.accuracyPercent - b.accuracyPercent
  );
  const sortedDesc = [...insights].sort(
    (a, b) => b.estimatedBand - a.estimatedBand || b.accuracyPercent - a.accuracyPercent
  );

  const weaknesses = sortedAsc.filter((item) => item.estimatedBand < progress.targetBand).slice(0, 3);
  const strengths = sortedDesc.filter((item) => item.estimatedBand >= progress.targetBand).slice(0, 3);

  const topWeakness = weaknesses[0];
  const priorityAction = topWeakness
    ? {
        headline: `Focus on ${topWeakness.subSkill}`,
        detail: topWeakness.suggestion,
        skill: topWeakness.skill,
        lessonId: topWeakness.recommendedLessonId,
      }
    : {
        headline: 'Complete your first diagnostic lesson',
        detail: 'Finish any 3-minute drill on the path to unlock tailored Band 8.0 coaching.',
        skill: 'listening' as IeltsSkill,
        lessonId: 'l-1',
      };

  return {
    strengths,
    weaknesses,
    allSubSkills: sortedDesc,
    priorityAction,
  };
}

export function diffCalendarDays(earlierIso: string, laterIso: string): number {
  const [y1, m1, d1] = earlierIso.split('-').map(Number);
  const [y2, m2, d2] = laterIso.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (24 * 60 * 60 * 1000));
}

export function getTodayIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Re-evaluate calendar state when the app is reopened or the local date rolls over. */
export function refreshStudyDay(progress: UserProgress, today = getTodayIsoDate()): UserProgress {
  if (!progress.lastStudyDate || progress.lastStudyDate === today) return progress;
  const gap = diffCalendarDays(progress.lastStudyDate, today);
  const expired = gap > (progress.streakFreezes > 0 ? 2 : 1);
  if (!progress.todayXp && (!expired || !progress.streakDays)) return progress;
  return { ...progress, todayXp: 0, streakDays: expired ? 0 : progress.streakDays };
}

export function updateDailyStreak(
  progress: UserProgress,
  todayIso: string,
  xpEarned: number
): UserProgress {
  const safeXp = Math.max(0, Math.round(xpEarned));
  const gap = progress.lastStudyDate ? diffCalendarDays(progress.lastStudyDate, todayIso) : 1;

  let nextStreak = progress.streakDays;
  let nextFreezes = progress.streakFreezes;
  let nextTodayXp = progress.todayXp;

  if (gap === 0) {
    // Already studied today
    nextTodayXp = progress.todayXp + safeXp;
    if (nextStreak === 0 && safeXp > 0) {
      nextStreak = 1;
    }
  } else if (gap === 1) {
    nextStreak = progress.streakDays + 1;
    nextTodayXp = safeXp;
  } else if (gap === 2 && progress.streakFreezes > 0) {
    // Streak freeze saves a single missed day
    nextFreezes = progress.streakFreezes - 1;
    nextStreak = progress.streakDays + 1;
    nextTodayXp = safeXp;
  } else if (gap > 1) {
    nextStreak = 1;
    nextTodayXp = safeXp;
  }

  const nextActiveDates = progress.activeDates.includes(todayIso)
    ? progress.activeDates
    : [...progress.activeDates, todayIso].slice(-30);

  return {
    ...progress,
    streakDays: nextStreak,
    longestStreak: Math.max(progress.longestStreak, nextStreak),
    streakFreezes: nextFreezes,
    xp: progress.xp + safeXp,
    todayXp: nextTodayXp,
    lastStudyDate: todayIso,
    activeDates: nextActiveDates,
  };
}

/**
 * Deterministic, 100% offline IELTS Speaking evaluator.
 * Analyzes fluency pacing (WPM), filler density, academic connectors, lexical variety, and clause complexity.
 */
export function evaluateSpeakingOffline(
  transcript: string,
  durationSec: number,
  targetKeywords: string[],
  modelBand85: string,
  followUpQuestion: string
): SpeakingEvaluation {
  const clean = transcript.trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const normalizedWords = words.map((w) => w.toLowerCase().replace(/[^a-z']/g, '')).filter(Boolean);
  const uniqueWords = new Set(normalizedWords);
  const lexicalDiversity = wordCount > 0 ? Number((uniqueWords.size / wordCount).toFixed(2)) : 0;

  const safeDuration = Math.max(8, durationSec);
  const wordsPerMinute = Math.round((wordCount / safeDuration) * 60);

  const lower = clean.toLowerCase();
  let fillerCount = 0;
  for (const filler of FILLER_WORDS) {
    const regex = new RegExp(`\\b${filler.replace(/\s+/g, '\\s+')}\\b`, 'gi');
    const matches = lower.match(regex);
    if (matches) fillerCount += matches.length;
  }

  let connectorCount = 0;
  for (const conn of ACADEMIC_CONNECTORS) {
    if (lower.includes(conn)) connectorCount += 1;
  }

  const matchedKeywords = targetKeywords.filter((kw) => lower.includes(kw.toLowerCase())).length;
  const longAcademicWords = normalizedWords.filter((w) => w.length >= 8).length;
  const sentences = clean.split(/[.!?]+/).filter((s) => s.trim().length > 3);
  const avgSentenceLen = sentences.length > 0 ? wordCount / sentences.length : wordCount;

  // Fluency & Coherence (4.5 - 8.5)
  let fluencyRaw = 5.0;
  if (wordCount >= 110) fluencyRaw += 1.6;
  else if (wordCount >= 65) fluencyRaw += 1.1;
  else if (wordCount >= 35) fluencyRaw += 0.6;
  if (wordsPerMinute >= 105 && wordsPerMinute <= 165) fluencyRaw += 0.8;
  else if (wordsPerMinute >= 80 && wordsPerMinute <= 185) fluencyRaw += 0.4;
  fluencyRaw += Math.min(1.0, connectorCount * 0.35);
  fluencyRaw -= Math.min(1.2, fillerCount * 0.25);
  const fluencyCoherence = roundIeltsBand(Math.max(4.5, Math.min(8.5, fluencyRaw)));

  // Lexical Resource
  let lexicalRaw = 5.0;
  if (lexicalDiversity >= 0.68 && wordCount >= 40) lexicalRaw += 1.2;
  else if (lexicalDiversity >= 0.56) lexicalRaw += 0.7;
  lexicalRaw += Math.min(1.2, longAcademicWords * 0.14);
  lexicalRaw += Math.min(0.9, matchedKeywords * 0.35);
  const lexicalResource = roundIeltsBand(Math.max(4.5, Math.min(8.5, lexicalRaw)));

  // Grammatical Range & Accuracy
  let grammarRaw = 5.2;
  if (avgSentenceLen >= 13 && avgSentenceLen <= 25) grammarRaw += 1.2;
  else if (avgSentenceLen >= 9) grammarRaw += 0.6;
  if (/\b(which|although|whereas|despite|having|would have|if i had)\b/i.test(clean)) {
    grammarRaw += 1.0;
  }
  if (sentences.length >= 4) grammarRaw += 0.5;
  const grammaticalRange = roundIeltsBand(Math.max(4.5, Math.min(8.5, grammarRaw)));

  // Pronunciation & Delivery proxy (based on pacing stability, low hesitation fillers, clear phrasing length)
  let pronRaw = 5.5;
  if (wordsPerMinute >= 105 && wordsPerMinute <= 165) pronRaw += 1.1;
  else if (wordsPerMinute >= 85) pronRaw += 0.6;
  if (fillerCount <= 1) pronRaw += 0.9;
  else if (fillerCount <= 3) pronRaw += 0.4;
  if (wordCount >= 55) pronRaw += 0.5;
  const pronunciationDelivery = roundIeltsBand(Math.max(4.5, Math.min(8.5, pronRaw)));

  const overallBand = roundIeltsBand(
    (fluencyCoherence + lexicalResource + grammaticalRange + pronunciationDelivery) / 4
  );

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (wordsPerMinute >= 105 && wordsPerMinute <= 165) {
    strengths.push(`Steady natural delivery pace at ${wordsPerMinute} WPM (ideal IELTS range: 110–160 WPM).`);
  } else if (wordsPerMinute < 105) {
    improvements.push(`Your speaking pace was ${wordsPerMinute} WPM—practice speaking in fuller thought chunks to build fluency.`);
  } else {
    improvements.push(`Your pace (${wordsPerMinute} WPM) was slightly rushed—add brief pauses after main points for clarity.`);
  }

  if (connectorCount >= 2) {
    strengths.push(`Effective discourse signposting with ${connectorCount} academic/cohesive connectors.`);
  } else {
    improvements.push('Weave in cohesive signposts ("To begin with", "However", "What surprised me most") to lift Coherence.');
  }

  if (fillerCount === 0) {
    strengths.push('Clean delivery with zero hesitation fillers detected.');
  } else {
    improvements.push(`Detected ${fillerCount} hesitation filler(s) ("um/like/basically")—pause silently instead while thinking.`);
  }

  if (longAcademicWords >= 5 || matchedKeywords >= 2) {
    strengths.push('Good range of topic-relevant vocabulary and multi-syllable academic lexis.');
  } else {
    improvements.push(
      `Incorporate more topic-specific vocabulary (e.g., ${targetKeywords.slice(0, 3).join(', ')}) to boost Lexical Resource.`
    );
  }

  if (wordCount < 55) {
    improvements.push(`Response was brief (${wordCount} words). Aim for 80–160+ words with a concrete personal example.`);
  }

  return {
    overallBand,
    fluencyCoherence,
    lexicalResource,
    grammaticalRange,
    pronunciationDelivery,
    wordsPerMinute,
    wordCount,
    fillerCount,
    lexicalDiversity,
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
    upgradedSample: modelBand85,
    examinerFollowUp: followUpQuestion,
    source: 'offline',
  };
}

/**
 * Deterministic, 100% offline IELTS Writing evaluator.
 */
export function evaluateWritingOffline(
  essay: string,
  minWords: number,
  promptKeywords: string[],
  sampleUpgrade: string
): WritingEvaluation {
  const clean = essay.trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const paragraphs = clean.split(/\n\s*\n/).filter((p) => p.trim().length > 15);
  const lower = clean.toLowerCase();
  const normalizedWords = words.map((w) => w.toLowerCase().replace(/[^a-z']/g, '')).filter(Boolean);
  const uniqueRatio = wordCount > 0 ? new Set(normalizedWords).size / wordCount : 0;

  let connectorHits = 0;
  for (const conn of ACADEMIC_CONNECTORS) {
    if (lower.includes(conn)) connectorHits += 1;
  }

  const keywordHits = promptKeywords.filter((k) => lower.includes(k.toLowerCase())).length;
  const complexWords = normalizedWords.filter((w) => w.length >= 8).length;
  const sentences = clean.split(/[.!?]+/).filter((s) => s.trim().length > 4);
  const avgSentenceLen = sentences.length > 0 ? wordCount / sentences.length : wordCount;

  // Task Response
  let taskRaw = 5.0;
  const lengthRatio = wordCount / Math.max(1, minWords);
  if (lengthRatio >= 1.0) taskRaw += 1.6;
  else if (lengthRatio >= 0.75) taskRaw += 1.0;
  else if (lengthRatio >= 0.5) taskRaw += 0.4;
  taskRaw += Math.min(1.1, keywordHits * 0.35);
  if (paragraphs.length >= 3) taskRaw += 0.6;
  const taskResponse = roundIeltsBand(Math.max(4.0, Math.min(8.5, taskRaw)));

  // Coherence & Cohesion
  let cohRaw = 5.0;
  if (paragraphs.length >= 4) cohRaw += 1.4;
  else if (paragraphs.length >= 2) cohRaw += 0.8;
  cohRaw += Math.min(1.5, connectorHits * 0.35);
  const coherenceCohesion = roundIeltsBand(Math.max(4.0, Math.min(8.5, cohRaw)));

  // Lexical Resource
  let lexRaw = 5.0;
  if (uniqueRatio >= 0.58 && wordCount >= 80) lexRaw += 1.2;
  else if (uniqueRatio >= 0.48) lexRaw += 0.7;
  lexRaw += Math.min(1.5, (complexWords / Math.max(1, wordCount)) * 11);
  const lexicalResource = roundIeltsBand(Math.max(4.0, Math.min(8.5, lexRaw)));

  // Grammatical Range
  let gramRaw = 5.2;
  if (avgSentenceLen >= 15 && avgSentenceLen <= 26) gramRaw += 1.3;
  else if (avgSentenceLen >= 11) gramRaw += 0.7;
  if (/\b(although|whereas|despite|which|whose|not only|nevertheless)\b/i.test(clean)) {
    gramRaw += 1.1;
  }
  const grammaticalRange = roundIeltsBand(Math.max(4.0, Math.min(8.5, gramRaw)));

  const overallBand = roundIeltsBand((taskResponse + coherenceCohesion + lexicalResource + grammaticalRange) / 4);

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (wordCount >= minWords) {
    strengths.push(`Met the target length (${wordCount} words vs ${minWords}-word minimum), avoiding Task Response penalties.`);
  } else {
    improvements.push(`Under the ${minWords}-word target (${wordCount} words). Expand body paragraphs with concrete examples.`);
  }

  if (paragraphs.length >= 3) {
    strengths.push(`Clear multi-paragraph essay architecture (${paragraphs.length} distinct paragraphs).`);
  } else {
    improvements.push('Organize your essay into 4 clear paragraphs: Introduction, Body 1, Body 2, and Conclusion.');
  }

  if (connectorHits >= 3) {
    strengths.push(`Strong cohesive flow using ${connectorHits} academic transition markers.`);
  } else {
    improvements.push('Add contrasting and causal connectors ("Conversely", "Consequently", "While it is true that...") between ideas.');
  }

  if (complexWords < Math.max(6, Math.round(wordCount * 0.1))) {
    improvements.push('Elevate lexical precision by replacing everyday verbs ("get", "make", "big") with academic collocations.');
  } else {
    strengths.push('Solid academic vocabulary density suitable for Band 7.0+ writing.');
  }

  return {
    overallBand,
    taskResponse,
    coherenceCohesion,
    lexicalResource,
    grammaticalRange,
    wordCount,
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
    upgradedExcerpt: sampleUpgrade,
    source: 'offline',
  };
}
