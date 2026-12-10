import mongoose from 'mongoose';
import QuestionAttempt from '../models/QuestionAttempt.js';
import Subject from '../models/Subject.js';
import Topic from '../models/Topic.js';

const DEFAULT_WEAK_THRESHOLD = 70;

const validateObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    const error = new Error(`Invalid ${label} format.`);
    error.statusCode = 400;
    throw error;
  }
  return value.toString();
};

const roundPercent = (value, total) => (total > 0 ? Math.round((value / total) * 100) : 0);

/**
 * Computes aggregated accuracy, time, and weak-topic analytics from attempt records.
 *
 * @param {Array<Object>} attempts
 * @param {Object} [options]
 * @param {Map<string, string>|Object} [options.subjectNames]
 * @param {Map<string, string>|Object} [options.topicNames]
 * @param {number} [options.weakThreshold=70]
 * @returns {Object} Aggregated performance metrics
 */
export const computePerformanceSummary = (attempts = [], options = {}) => {
  const weakThreshold = Number.isFinite(Number(options.weakThreshold))
    ? Number(options.weakThreshold)
    : DEFAULT_WEAK_THRESHOLD;
  const getSubjectName = (id) => (
    options.subjectNames instanceof Map
      ? options.subjectNames.get(id)
      : options.subjectNames?.[id]
  ) || 'Subject';
  const getTopicName = (id) => (
    options.topicNames instanceof Map
      ? options.topicNames.get(id)
      : options.topicNames?.[id]
  ) || 'Topic';

  const totalAttempts = attempts.length;
  let correctAttempts = 0;
  let scoreSum = 0;
  let totalTimeSeconds = 0;

  const subjectMap = new Map();
  const topicMap = new Map();
  const typeMap = new Map();

  for (const attempt of attempts) {
    const isCorrect = Boolean(attempt.isCorrect);
    const score = typeof attempt.score === 'number' ? attempt.score : (isCorrect ? 1 : 0);
    const time = Math.max(0, Number(attempt.timeTakenSeconds) || 0);

    if (isCorrect) correctAttempts += 1;
    scoreSum += score;
    totalTimeSeconds += time;

    const subjectId = attempt.subjectId ? attempt.subjectId.toString() : null;
    if (subjectId) {
      const current = subjectMap.get(subjectId) || {
        subjectId,
        subjectName: getSubjectName(subjectId),
        totalAttempts: 0,
        correctAttempts: 0,
        scoreSum: 0,
        totalTimeSeconds: 0,
      };
      current.totalAttempts += 1;
      if (isCorrect) current.correctAttempts += 1;
      current.scoreSum += score;
      current.totalTimeSeconds += time;
      subjectMap.set(subjectId, current);
    }

    const topicId = attempt.topicId ? attempt.topicId.toString() : null;
    if (topicId) {
      const current = topicMap.get(topicId) || {
        topicId,
        topicName: getTopicName(topicId),
        subjectId,
        totalAttempts: 0,
        correctAttempts: 0,
        scoreSum: 0,
        totalTimeSeconds: 0,
      };
      current.totalAttempts += 1;
      if (isCorrect) current.correctAttempts += 1;
      current.scoreSum += score;
      current.totalTimeSeconds += time;
      topicMap.set(topicId, current);
    }

    const qType = attempt.questionType || 'Unknown';
    const typeEntry = typeMap.get(qType) || {
      questionType: qType,
      totalAttempts: 0,
      correctAttempts: 0,
    };
    typeEntry.totalAttempts += 1;
    if (isCorrect) typeEntry.correctAttempts += 1;
    typeMap.set(qType, typeEntry);
  }

  const bySubject = [...subjectMap.values()].map((entry) => ({
    subjectId: entry.subjectId,
    subjectName: entry.subjectName,
    totalAttempts: entry.totalAttempts,
    correctAttempts: entry.correctAttempts,
    accuracyPercent: roundPercent(entry.correctAttempts, entry.totalAttempts),
    averageScorePercent: roundPercent(entry.scoreSum, entry.totalAttempts),
    averageTimeSeconds: entry.totalAttempts > 0
      ? Math.round(entry.totalTimeSeconds / entry.totalAttempts)
      : 0,
  }));

  const byTopic = [...topicMap.values()].map((entry) => {
    const accuracyPercent = roundPercent(entry.correctAttempts, entry.totalAttempts);
    return {
      topicId: entry.topicId,
      topicName: entry.topicName,
      subjectId: entry.subjectId,
      totalAttempts: entry.totalAttempts,
      correctAttempts: entry.correctAttempts,
      accuracyPercent,
      averageScorePercent: roundPercent(entry.scoreSum, entry.totalAttempts),
      averageTimeSeconds: entry.totalAttempts > 0
        ? Math.round(entry.totalTimeSeconds / entry.totalAttempts)
        : 0,
      isWeak: accuracyPercent < weakThreshold,
    };
  });

  const weakTopics = byTopic
    .filter((topic) => topic.isWeak)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);

  const byQuestionType = [...typeMap.values()].map((entry) => ({
    questionType: entry.questionType,
    totalAttempts: entry.totalAttempts,
    correctAttempts: entry.correctAttempts,
    accuracyPercent: roundPercent(entry.correctAttempts, entry.totalAttempts),
  }));

  return {
    overall: {
      totalAttempts,
      correctAttempts,
      accuracyPercent: roundPercent(correctAttempts, totalAttempts),
      averageScorePercent: roundPercent(scoreSum, totalAttempts),
      totalTimeSeconds,
      averageTimeSeconds: totalAttempts > 0 ? Math.round(totalTimeSeconds / totalAttempts) : 0,
    },
    weakThreshold,
    bySubject,
    byTopic,
    weakTopics,
    byQuestionType,
  };
};

export const getPerformanceAnalytics = async (userId, filters = {}) => {
  const authUserId = validateObjectId(userId, 'userId');
  const query = { userId: authUserId };

  if (filters.subjectId) {
    query.subjectId = validateObjectId(filters.subjectId, 'subjectId');
  }
  if (filters.topicId) {
    query.topicId = validateObjectId(filters.topicId, 'topicId');
  }

  const attempts = await QuestionAttempt.find(query).lean();
  const subjectIds = [...new Set(attempts.map((a) => a.subjectId?.toString()).filter(Boolean))];
  const topicIds = [...new Set(attempts.map((a) => a.topicId?.toString()).filter(Boolean))];

  const [subjects, topics] = await Promise.all([
    subjectIds.length > 0
      ? Subject.find({ _id: { $in: subjectIds }, userId: authUserId }).select('_id name').lean()
      : [],
    topicIds.length > 0
      ? Topic.find({ _id: { $in: topicIds }, userId: authUserId }).select('_id name').lean()
      : [],
  ]);

  const subjectNames = new Map(subjects.map((s) => [s._id.toString(), s.name]));
  const topicNames = new Map(topics.map((t) => [t._id.toString(), t.name]));

  return computePerformanceSummary(attempts, {
    subjectNames,
    topicNames,
    weakThreshold: filters.weakThreshold,
  });
};

export default {
  computePerformanceSummary,
  getPerformanceAnalytics,
};

