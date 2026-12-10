import mongoose from 'mongoose';
import { PracticeSession } from '../models/PracticeSession.js';
import { Question } from '../models/Question.js';

const VALID_TYPES = new Set([
  'MCQ', 'Flashcard', 'TrueFalse', 'OneWord', 'FillInTheBlank', 'MatchTheFollowing',
  'Sequence', 'SpotTheMistake', 'WhatHappensNext', 'SHORT', 'LONG',
  'ShortAnswer', 'TRUE_FALSE', 'FILL_BLANK',
]);
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard', 'mixed']);
const MAX_QUESTIONS = 50;

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const objectId = (value, name) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw fail(`Invalid ${name} format.`);
  }
  return value.toString();
};

const shuffle = (items) => {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
};

const publicQuestion = (question) => {
  const value = typeof question.toObject === 'function' ? question.toObject() : { ...question };
  delete value.correctAnswer;
  delete value.idealAnswer;
  delete value.sourceChunks;
  delete value.aiMetadata;
  return value;
};

const normalizeAnswer = (value) => {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return value.trim().toLowerCase();
  return value;
};

export const evaluateObjectiveAnswer = (question, answer) => {
  const type = question.type;
  if (type === 'MatchTheFollowing') {
    const expected = (question.pairs || []).map((pair) => `${pair.left}:${pair.right}`);
    const received = Array.isArray(answer) ? answer : [];
    return expected.length === received.length
      && expected.every((item, index) => normalizeAnswer(item) === normalizeAnswer(received[index]));
  }
  if (type === 'Sequence') {
    const expected = question.orderedItems || [];
    return Array.isArray(answer)
      && expected.length === answer.length
      && expected.every((item, index) => normalizeAnswer(item) === normalizeAnswer(answer[index]));
  }
  return normalizeAnswer(answer) === normalizeAnswer(question.correctAnswer);
};

const sessionResponse = (session, questions = []) => ({
  session: session.toObject ? session.toObject() : session,
  questions,
});

export const startPracticeSession = async (userId, options = {}) => {
  const authenticatedUserId = objectId(userId, 'userId');
  const subjectId = objectId(options.subjectId, 'subjectId');
  const unitId = options.unitId ? objectId(options.unitId, 'unitId') : undefined;
  const topicId = options.topicId ? objectId(options.topicId, 'topicId') : undefined;
  const difficulty = (options.difficulty || 'mixed').toLowerCase();
  const count = Number(options.count || 10);
  if (!VALID_DIFFICULTIES.has(difficulty)) throw fail('Invalid difficulty.');
  if (!Number.isInteger(count) || count < 1 || count > MAX_QUESTIONS) {
    throw fail(`count must be an integer between 1 and ${MAX_QUESTIONS}.`);
  }

  const types = options.types || options.type || [];
  const requestedTypes = Array.isArray(types) ? types : [types];
  if (requestedTypes.some((type) => !VALID_TYPES.has(type))) {
    throw fail('One or more question types are invalid.');
  }

  const filter = {
    userId: authenticatedUserId,
    subjectId,
    status: 'active',
  };
  if (unitId) filter.unitId = unitId;
  if (topicId) filter.topicId = topicId;
  if (difficulty !== 'mixed') filter.difficulty = difficulty;
  if (requestedTypes.length > 0) filter.type = { $in: requestedTypes };

  const candidates = await Question.find(filter).lean();
  const selected = shuffle(candidates).slice(0, count);
  if (selected.length === 0) throw fail('No practice questions match the selected filters.', 404);

  const session = await PracticeSession.create({
    userId: authenticatedUserId,
    subjectId,
    unitId,
    topicId,
    filters: { difficulty, types: requestedTypes },
    questionIds: selected.map((question) => question._id),
  });
  return sessionResponse(session, selected.map(publicQuestion));
};

export const getPracticeSession = async (userId, sessionId) => {
  const session = await PracticeSession.findOne({
    _id: objectId(sessionId, 'sessionId'),
    userId: objectId(userId, 'userId'),
  }).lean();
  if (!session) throw fail('Practice session not found.', 404);
  const questions = await Question.find({
    _id: { $in: session.questionIds },
    userId: session.userId,
  }).lean();
  const orderedQuestions = session.questionIds
    .map((id) => questions.find((question) => question._id.toString() === id.toString()))
    .filter(Boolean)
    .map(publicQuestion);
  return sessionResponse(session, orderedQuestions);
};

export const submitPracticeAnswer = async (userId, sessionId, questionId, answer, timeTakenSeconds = 0) => {
  if (answer === undefined || answer === null) {
    throw fail('answer is required.');
  }
  const session = await PracticeSession.findOne({
    _id: objectId(sessionId, 'sessionId'),
    userId: objectId(userId, 'userId'),
  });
  if (!session) throw fail('Practice session not found.', 404);
  if (session.status !== 'active') throw fail('Practice session is no longer active.', 409);
  const question = await Question.findOne({
    _id: objectId(questionId, 'questionId'),
    userId: session.userId,
  }).lean();
  if (!question || !session.questionIds.some((id) => id.toString() === question._id.toString())) {
    throw fail('Question is not part of this practice session.', 400);
  }
  if (session.answers.some((item) => item.questionId.toString() === question._id.toString())) {
    throw fail('This question has already been answered.', 409);
  }

  const isCorrect = evaluateObjectiveAnswer(question, answer);
  session.answers.push({
    questionId: question._id,
    answer,
    isCorrect,
    score: isCorrect ? 1 : 0,
    timeTakenSeconds: Math.max(0, Number(timeTakenSeconds) || 0),
  });
  session.currentIndex = session.answers.length;
  session.score = session.answers.reduce((total, item) => total + item.score, 0);
  await session.save();
  return {
    sessionId: session._id,
    questionId: question._id,
    isCorrect,
    score: session.score,
    answered: session.answers.length,
    total: session.questionIds.length,
    explanation: question.explanation,
  };
};

export const completePracticeSession = async (userId, sessionId) => {
  const session = await PracticeSession.findOne({
    _id: objectId(sessionId, 'sessionId'),
    userId: objectId(userId, 'userId'),
  });
  if (!session) throw fail('Practice session not found.', 404);
  if (session.status === 'active') {
    session.status = 'completed';
    session.completedAt = new Date();
    await session.save();
  }
  return {
    session: session.toObject(),
    accuracy: session.questionIds.length
      ? Math.round((session.score / session.questionIds.length) * 100)
      : 0,
  };
};
