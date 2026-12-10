import RevisionSchedule from '../models/RevisionSchedule.js';
import { Question } from '../models/Question.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const DIFFICULTY_MULTIPLIER = {
  easy: 1.15,
  medium: 1.0,
  mixed: 1.0,
  hard: 0.85,
};

const scoreToQuality = (score) => {
  const clamped = Math.max(0, Math.min(1, Number(score) || 0));
  if (clamped >= 0.9) return 5;
  if (clamped >= 0.75) return 4;
  if (clamped >= 0.6) return 3;
  if (clamped >= 0.4) return 2;
  if (clamped >= 0.2) return 1;
  return 0;
};

/**
 * Pure SM-2 spaced repetition calculation.
 *
 * @param {Object} params
 * @param {number} [params.repetitions=0]
 * @param {number} [params.intervalDays=0]
 * @param {number} [params.easeFactor=2.5]
 * @param {number} params.score - Normalized 0..1 performance score
 * @param {string} [params.difficulty='medium']
 * @param {Date} [params.now=new Date()]
 * @returns {Object} Updated repetitions, intervalDays, easeFactor, quality, nextRevisionAt
 */
export const calculateSm2Schedule = ({
  repetitions = 0,
  intervalDays = 0,
  easeFactor = 2.5,
  score = 0,
  difficulty = 'medium',
  now = new Date(),
}) => {
  const quality = scoreToQuality(score);
  const currentEf = Math.max(1.3, Number(easeFactor) || 2.5);
  const currentReps = Math.max(0, Math.floor(Number(repetitions) || 0));
  const currentInterval = Math.max(0, Number(intervalDays) || 0);
  const diffKey = String(difficulty || 'medium').toLowerCase();
  const multiplier = DIFFICULTY_MULTIPLIER[diffKey] ?? 1.0;

  let nextRepetitions;
  let nextIntervalDays;

  if (quality < 3) {
    nextRepetitions = 0;
    nextIntervalDays = 1;
  } else {
    if (currentReps === 0) {
      nextIntervalDays = 1;
    } else if (currentReps === 1) {
      nextIntervalDays = 6;
    } else {
      nextIntervalDays = Math.round(currentInterval * currentEf);
    }
    nextRepetitions = currentReps + 1;
    nextIntervalDays = Math.max(1, Math.round(nextIntervalDays * multiplier));
  }

  const nextEaseFactor = Number(
    Math.max(
      1.3,
      currentEf + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)),
    ).toFixed(2),
  );

  const baseTime = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const nextRevisionAt = new Date(baseTime + nextIntervalDays * DAY_MS);

  return {
    quality,
    repetitions: nextRepetitions,
    intervalDays: nextIntervalDays,
    easeFactor: nextEaseFactor,
    lastReviewedAt: new Date(baseTime),
    nextRevisionAt,
  };
};

export const updateScheduleForReview = async ({
  userId,
  subjectId,
  unitId,
  topicId,
  targetType = 'topic',
  targetId,
  score,
  difficulty = 'medium',
  now = new Date(),
}) => {
  const resolvedTargetId = targetId || topicId || subjectId;
  const existing = await RevisionSchedule.findOne({
    userId,
    targetType,
    targetId: resolvedTargetId,
  });

  const computed = calculateSm2Schedule({
    repetitions: existing?.repetitions ?? 0,
    intervalDays: existing?.intervalDays ?? 0,
    easeFactor: existing?.easeFactor ?? 2.5,
    score,
    difficulty,
    now,
  });

  if (existing) {
    existing.subjectId = subjectId;
    if (unitId) existing.unitId = unitId;
    if (topicId) existing.topicId = topicId;
    existing.repetitions = computed.repetitions;
    existing.intervalDays = computed.intervalDays;
    existing.easeFactor = computed.easeFactor;
    existing.lastScore = Math.max(0, Math.min(1, Number(score) || 0));
    existing.lastDifficulty = difficulty;
    existing.lastReviewedAt = computed.lastReviewedAt;
    existing.nextRevisionAt = computed.nextRevisionAt;
    return existing.save();
  }

  return RevisionSchedule.create({
    userId,
    subjectId,
    unitId,
    topicId,
    targetType,
    targetId: resolvedTargetId,
    repetitions: computed.repetitions,
    intervalDays: computed.intervalDays,
    easeFactor: computed.easeFactor,
    lastScore: Math.max(0, Math.min(1, Number(score) || 0)),
    lastDifficulty: difficulty,
    lastReviewedAt: computed.lastReviewedAt,
    nextRevisionAt: computed.nextRevisionAt,
  });
};

export const updateSchedulesFromPracticeSession = async (session) => {
  if (!session || !Array.isArray(session.answers) || session.answers.length === 0) {
    return [];
  }

  const questionIds = session.answers.map((a) => a.questionId).filter(Boolean);
  const questions = await Question.find({
    _id: { $in: questionIds },
    userId: session.userId,
  }).select('_id subjectId unitId topicId difficulty').lean();

  const questionMap = new Map(questions.map((q) => [q._id.toString(), q]));
  const topicBuckets = new Map();

  for (const ans of session.answers) {
    const q = questionMap.get(ans.questionId?.toString());
    const topicId = q?.topicId?.toString() || session.topicId?.toString() || null;
    const subjectId = q?.subjectId?.toString() || session.subjectId?.toString();
    const unitId = q?.unitId?.toString() || session.unitId?.toString() || undefined;
    const targetType = topicId ? 'topic' : 'subject';
    const targetId = topicId || subjectId;
    if (!targetId) continue;

    const bucketKey = `${targetType}:${targetId}`;
    const bucket = topicBuckets.get(bucketKey) || {
      subjectId,
      unitId,
      topicId: topicId || undefined,
      targetType,
      targetId,
      scores: [],
      difficulty: q?.difficulty || session.filters?.difficulty || 'medium',
    };
    bucket.scores.push(typeof ans.score === 'number' ? ans.score : (ans.isCorrect ? 1 : 0));
    topicBuckets.set(bucketKey, bucket);
  }

  const updated = [];
  for (const bucket of topicBuckets.values()) {
    const avgScore = bucket.scores.reduce((sum, val) => sum + val, 0) / bucket.scores.length;
    const schedule = await updateScheduleForReview({
      userId: session.userId,
      subjectId: bucket.subjectId,
      unitId: bucket.unitId,
      topicId: bucket.topicId,
      targetType: bucket.targetType,
      targetId: bucket.targetId,
      score: avgScore,
      difficulty: bucket.difficulty,
    });
    updated.push(schedule);
  }

  return updated;
};

export default {
  calculateSm2Schedule,
  updateScheduleForReview,
  updateSchedulesFromPracticeSession,
};

