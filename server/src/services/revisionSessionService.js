import mongoose from 'mongoose';
import RevisionSchedule from '../models/RevisionSchedule.js';
import Question from '../models/Question.js';
import Flashcard from '../models/Flashcard.js';
import Topic from '../models/Topic.js';
import Subject from '../models/Subject.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { updateScheduleForReview } from './spacedRepetitionService.js';
import { recordLearningActivity } from './userProgressService.js';

const FLASHCARD_RATING_SCORE = {
  easy: 1.0,
  good: 0.8,
  hard: 0.5,
  again: 0.2,
};

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const validateObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw fail(`Invalid ${label} format.`);
  }
  return value.toString();
};

const endOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
};

/**
 * Builds a unified revision queue combining questions and flashcards.
 */
export const buildUnifiedRevisionItems = (questions = [], flashcards = []) => {
  const normalizedQuestions = questions.map((q) => {
    const obj = typeof q.toObject === 'function' ? q.toObject() : { ...q };
    delete obj.correctAnswer;
    delete obj.idealAnswer;
    delete obj.sourceChunks;
    delete obj.aiMetadata;
    return {
      itemType: 'question',
      ...obj,
    };
  });

  const normalizedFlashcards = flashcards.map((f) => {
    const obj = typeof f.toObject === 'function' ? f.toObject() : { ...f };
    delete obj.sourceChunks;
    delete obj.aiMetadata;
    return {
      itemType: 'flashcard',
      type: 'Flashcard',
      ...obj,
    };
  });

  const combined = [];
  const maxLen = Math.max(normalizedQuestions.length, normalizedFlashcards.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i < normalizedFlashcards.length) combined.push(normalizedFlashcards[i]);
    if (i < normalizedQuestions.length) combined.push(normalizedQuestions[i]);
  }
  return combined;
};

/**
 * Fetches "Today's Revision" topics due for review based on RevisionSchedule.
 */
export const getTodaysRevision = async (userId, options = {}) => {
  const authUserId = validateObjectId(userId, 'userId');
  const cutoff = endOfDay(options.now ? new Date(options.now) : new Date());
  const limit = Math.min(50, Math.max(1, Number(options.limit || 20)));

  const scheduleQuery = {
    userId: authUserId,
    nextRevisionAt: { $lte: cutoff },
  };
  if (options.subjectId) {
    scheduleQuery.subjectId = validateObjectId(options.subjectId, 'subjectId');
  }

  const dueSchedules = await RevisionSchedule.find(scheduleQuery)
    .sort({ nextRevisionAt: 1 })
    .limit(limit)
    .lean();

  const subjectIds = [...new Set(dueSchedules.map((s) => s.subjectId?.toString()).filter(Boolean))];
  const topicIds = [...new Set(dueSchedules.map((s) => s.topicId?.toString()).filter(Boolean))];

  const [subjects, topics] = await Promise.all([
    subjectIds.length > 0
      ? Subject.find({ _id: { $in: subjectIds }, userId: authUserId }).select('_id name colour').lean()
      : [],
    topicIds.length > 0
      ? Topic.find({ _id: { $in: topicIds }, userId: authUserId }).select('_id name unitId subjectId').lean()
      : [],
  ]);

  const subjectMap = new Map(subjects.map((s) => [s._id.toString(), s]));
  const topicMap = new Map(topics.map((t) => [t._id.toString(), t]));

  const dueTopics = dueSchedules.map((schedule) => {
    const sub = subjectMap.get(schedule.subjectId?.toString());
    const topic = topicMap.get(schedule.topicId?.toString());
    return {
      scheduleId: schedule._id,
      targetType: schedule.targetType,
      targetId: schedule.targetId,
      subjectId: schedule.subjectId,
      subjectName: sub?.name || 'Subject',
      subjectColour: sub?.colour || '#5e5ce6',
      topicId: schedule.topicId || null,
      topicName: topic?.name || sub?.name || 'General Review',
      repetitions: schedule.repetitions,
      intervalDays: schedule.intervalDays,
      easeFactor: schedule.easeFactor,
      lastScore: schedule.lastScore,
      nextRevisionAt: schedule.nextRevisionAt,
    };
  });

  return {
    date: cutoff.toISOString().slice(0, 10),
    dueCount: dueTopics.length,
    dueTopics,
  };
};

/**
 * Starts a unified revision session combining due questions and flashcards.
 */
export const startUnifiedRevisionSession = async (userId, options = {}) => {
  const authUserId = validateObjectId(userId, 'userId');
  const subjectId = options.subjectId ? validateObjectId(options.subjectId, 'subjectId') : undefined;
  const topicId = options.topicId ? validateObjectId(options.topicId, 'topicId') : undefined;
  const questionLimit = Math.min(30, Math.max(0, Number(options.questionLimit ?? 10)));
  const flashcardLimit = Math.min(30, Math.max(0, Number(options.flashcardLimit ?? 10)));

  let targetTopicIds = topicId ? [topicId] : [];
  let resolvedSubjectId = subjectId;

  if (targetTopicIds.length === 0) {
    const todays = await getTodaysRevision(authUserId, { subjectId });
    targetTopicIds = todays.dueTopics.map((d) => d.topicId?.toString()).filter(Boolean);
    if (!resolvedSubjectId && todays.dueTopics[0]?.subjectId) {
      resolvedSubjectId = todays.dueTopics[0].subjectId.toString();
    }
  }

  const questionFilter = { userId: authUserId, status: 'active' };
  const flashcardFilter = { userId: authUserId, status: 'active' };

  if (resolvedSubjectId) {
    questionFilter.subjectId = resolvedSubjectId;
    flashcardFilter.subjectId = resolvedSubjectId;
  }
  if (targetTopicIds.length > 0) {
    questionFilter.topicId = { $in: targetTopicIds };
    flashcardFilter.topicId = { $in: targetTopicIds };
  }

  const [questions, flashcards] = await Promise.all([
    questionLimit > 0 ? Question.find(questionFilter).limit(questionLimit).lean() : [],
    flashcardLimit > 0 ? Flashcard.find(flashcardFilter).limit(flashcardLimit).lean() : [],
  ]);

  const items = buildUnifiedRevisionItems(questions, flashcards);
  if (items.length === 0) {
    throw fail('No questions or flashcards are available for revision.', 404);
  }

  const effectiveSubjectId = resolvedSubjectId
    || questions[0]?.subjectId?.toString()
    || flashcards[0]?.subjectId?.toString();

  let session = null;
  if (questions.length > 0 && effectiveSubjectId) {
    session = await PracticeSession.create({
      userId: authUserId,
      subjectId: effectiveSubjectId,
      topicId: topicId || undefined,
      filters: { difficulty: 'mixed', types: [] },
      questionIds: questions.map((q) => q._id),
    });
  }

  return {
    sessionId: session?._id?.toString() || new mongoose.Types.ObjectId().toString(),
    practiceSessionId: session?._id?.toString() || null,
    subjectId: effectiveSubjectId || null,
    items,
    counts: {
      questions: questions.length,
      flashcards: flashcards.length,
      total: items.length,
    },
  };
};

/**
 * Completes a unified revision session and updates spaced-repetition schedules.
 */
export const completeUnifiedRevisionSession = async (userId, sessionId, payload = {}) => {
  const authUserId = validateObjectId(userId, 'userId');
  const flashcardRatings = Array.isArray(payload.flashcardRatings) ? payload.flashcardRatings : [];
  const questionResults = Array.isArray(payload.questionResults) ? payload.questionResults : [];

  let practiceSession = null;
  if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
    practiceSession = await PracticeSession.findOne({ _id: sessionId, userId: authUserId });
    if (practiceSession && practiceSession.status === 'active') {
      practiceSession.status = 'completed';
      practiceSession.completedAt = new Date();
      await practiceSession.save();
    }
  }

  const topicBuckets = new Map();
  const addBucketScore = ({ subjectId, unitId, topicId, score, difficulty = 'medium' }) => {
    if (!subjectId && !topicId) return;
    const key = `${topicId || subjectId}`;
    const bucket = topicBuckets.get(key) || {
      subjectId,
      unitId,
      topicId,
      scores: [],
      difficulty,
    };
    bucket.scores.push(Math.max(0, Math.min(1, Number(score) || 0)));
    topicBuckets.set(key, bucket);
  };

  for (const item of flashcardRatings) {
    const score = typeof item.score === 'number'
      ? item.score
      : (FLASHCARD_RATING_SCORE[String(item.rating || '').toLowerCase()] ?? 0.8);
    addBucketScore({
      subjectId: item.subjectId,
      unitId: item.unitId,
      topicId: item.topicId,
      score,
      difficulty: item.difficulty || 'medium',
    });
  }

  for (const item of questionResults) {
    const score = typeof item.score === 'number' ? item.score : (item.isCorrect ? 1 : 0);
    addBucketScore({
      subjectId: item.subjectId,
      unitId: item.unitId,
      topicId: item.topicId,
      score,
      difficulty: item.difficulty || 'medium',
    });
  }

  const updatedSchedules = [];
  for (const bucket of topicBuckets.values()) {
    const avgScore = bucket.scores.reduce((s, v) => s + v, 0) / bucket.scores.length;
    const schedule = await updateScheduleForReview({
      userId: authUserId,
      subjectId: bucket.subjectId,
      unitId: bucket.unitId,
      topicId: bucket.topicId,
      targetType: bucket.topicId ? 'topic' : 'subject',
      targetId: bucket.topicId || bucket.subjectId,
      score: avgScore,
      difficulty: bucket.difficulty,
    });
    updatedSchedules.push(schedule);
  }

  let totalXpAwarded = 0;
  let latestProgress = null;
  if (flashcardRatings.length > 0) {
    const fcProgress = await recordLearningActivity(authUserId, {
      type: 'flashcard',
      count: flashcardRatings.length,
    }).catch(() => null);
    if (fcProgress) {
      totalXpAwarded += fcProgress.xpEarned;
      latestProgress = fcProgress;
    }
  }
  const sessionProgress = await recordLearningActivity(authUserId, {
    type: 'session',
  }).catch(() => null);
  if (sessionProgress) {
    totalXpAwarded += sessionProgress.xpEarned;
    latestProgress = sessionProgress;
  }

  return {
    sessionId,
    completedAt: practiceSession?.completedAt || new Date(),
    schedulesUpdatedCount: updatedSchedules.length,
    schedules: updatedSchedules,
    xpAwarded: totalXpAwarded,
    ...(latestProgress ? { progress: latestProgress } : {}),
  };
};

export default {
  buildUnifiedRevisionItems,
  getTodaysRevision,
  startUnifiedRevisionSession,
  completeUnifiedRevisionSession,
};

