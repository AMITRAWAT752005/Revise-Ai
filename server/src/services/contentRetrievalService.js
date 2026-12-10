import mongoose from 'mongoose';
import { Question } from '../models/Question.js';
import { Flashcard } from '../models/Flashcard.js';
import { StudyMaterial } from '../models/StudyMaterial.js';
import { validateHierarchyOwnership } from './studyMaterialService.js';

const isValidObjectId = (id) =>
  typeof id === 'string' && id.trim().length > 0 && mongoose.Types.ObjectId.isValid(id.trim());

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const VALID_STATUSES = new Set(['active', 'archived', 'failed', 'all']);
const VALID_SORTS = new Set(['newest', 'oldest', 'difficulty']);

const ALL_QUESTION_TYPES = new Set([
  'MCQ',
  'Flashcard',
  'TrueFalse',
  'OneWord',
  'FillInTheBlank',
  'MatchTheFollowing',
  'Sequence',
  'SpotTheMistake',
  'WhatHappensNext',
  'ShortAnswer',
  'SHORT',
  'LONG',
  'TRUE_FALSE',
  'FILL_BLANK',
]);

/**
 * Validates and normalizes pagination and sort parameters.
 */
const validatePaginationAndSort = (page, limit, sort) => {
  let pageNum = 1;
  if (page !== undefined && page !== null && page !== '') {
    const parsedPage = Number(page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      const error = new Error('page must be a positive integer (>= 1)');
      error.statusCode = 400;
      throw error;
    }
    pageNum = parsedPage;
  }

  let limitNum = 20;
  if (limit !== undefined && limit !== null && limit !== '') {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
      const error = new Error('limit must be a positive integer between 1 and 100');
      error.statusCode = 400;
      throw error;
    }
    if (parsedLimit > 100) {
      const error = new Error('limit cannot exceed 100');
      error.statusCode = 400;
      throw error;
    }
    limitNum = parsedLimit;
  }

  if (sort && !VALID_SORTS.has(sort)) {
    const error = new Error(`Invalid sort option '${sort}'. Must be newest, oldest, or difficulty.`);
    error.statusCode = 400;
    throw error;
  }

  // Stable ordering: secondary sort on _id guarantees deterministic pagination
  let sortOption = { createdAt: -1, _id: -1 };
  if (sort === 'oldest') {
    sortOption = { createdAt: 1, _id: 1 };
  } else if (sort === 'difficulty') {
    sortOption = { difficulty: 1, createdAt: -1, _id: -1 };
  }

  return { pageNum, limitNum, sortOption };
};

/**
 * Validates academic hierarchy and material references.
 */
const validateHierarchyParams = async (userId, subjectId, unitId, topicId, materialId) => {
  if (subjectId && !isValidObjectId(subjectId)) {
    const error = new Error('Invalid subjectId format');
    error.statusCode = 400;
    throw error;
  }
  if (unitId && !isValidObjectId(unitId)) {
    const error = new Error('Invalid unitId format');
    error.statusCode = 400;
    throw error;
  }
  if (topicId && !isValidObjectId(topicId)) {
    const error = new Error('Invalid topicId format');
    error.statusCode = 400;
    throw error;
  }
  if (materialId && !isValidObjectId(materialId)) {
    const error = new Error('Invalid materialId format');
    error.statusCode = 400;
    throw error;
  }

  // Hierarchical dependencies
  if (topicId && !unitId) {
    const error = new Error('unitId is required when topicId is provided');
    error.statusCode = 400;
    throw error;
  }
  if (unitId && !subjectId) {
    const error = new Error('subjectId is required when unitId is provided');
    error.statusCode = 400;
    throw error;
  }

  if (subjectId) {
    await validateHierarchyOwnership(userId.toString(), subjectId, unitId, topicId);
  }

  if (materialId) {
    const material = typeof StudyMaterial.findById === 'function'
      ? await StudyMaterial.findById(materialId)
      : null;
    if (material) {
      if (material.userId && material.userId.toString() !== userId.toString()) {
        const error = new Error('Unauthorized material access');
        error.statusCode = 403;
        throw error;
      }
      if (subjectId && material.subjectId && material.subjectId.toString() !== subjectId.toString()) {
        const error = new Error('Material does not belong to the specified subject');
        error.statusCode = 400;
        throw error;
      }
    }
  }
};

/**
 * Parses and validates an array or comma-separated list of batch ObjectIds.
 */
const parseBatchIds = (ids) => {
  if (ids === undefined || ids === null || ids === '') return null;

  const rawIds = Array.isArray(ids)
    ? ids
    : typeof ids === 'string'
      ? ids.split(',').map((s) => s.trim()).filter(Boolean)
      : null;

  if (!rawIds || rawIds.length === 0) {
    const error = new Error('ids must be a non-empty array or comma-separated list of IDs');
    error.statusCode = 400;
    throw error;
  }

  if (rawIds.length > 100) {
    const error = new Error('Batch size cannot exceed 100 IDs');
    error.statusCode = 400;
    throw error;
  }

  for (const id of rawIds) {
    if (!isValidObjectId(id)) {
      const error = new Error(`Invalid ID format in batch request: '${id}'`);
      error.statusCode = 400;
      throw error;
    }
  }

  return rawIds;
};

/**
 * Retrieves paginated questions for the authenticated user, filtered by academic hierarchy,
 * content type, difficulty, and status.
 *
 * @param {string} userId - Authenticated user's ID
 * @param {Object} queryOptions - Filters & pagination parameters
 * @returns {Promise<Object>} { questions, pagination }
 */
export const getQuestions = async (userId, queryOptions = {}) => {
  if (!userId || !isValidObjectId(userId.toString())) {
    const error = new Error('Authentication required: Valid userId must be provided');
    error.statusCode = 401;
    throw error;
  }

  const {
    subjectId,
    unitId,
    topicId,
    materialId,
    type,
    difficulty,
    status,
    search,
    ids,
    page,
    limit,
    sort,
  } = queryOptions;

  // 1. Validate hierarchy parameters & ownership
  await validateHierarchyParams(userId, subjectId, unitId, topicId, materialId);

  // 2. Validate pagination & sorting
  const { pageNum, limitNum, sortOption } = validatePaginationAndSort(page, limit, sort);

  // 3. Parse batch IDs if provided
  const batchIds = parseBatchIds(ids);

  // 4. Build filter strictly scoped to authenticated user (immutable)
  const filter = {
    userId: userId.toString(),
  };

  if (subjectId) filter.subjectId = subjectId;
  if (unitId) filter.unitId = unitId;
  if (topicId) filter.topicId = topicId;
  if (materialId) filter.materialId = materialId;
  if (batchIds) filter._id = { $in: batchIds };

  // 5. Content type filter
  if (type) {
    if (!ALL_QUESTION_TYPES.has(type)) {
      const error = new Error(`Invalid question type '${type}'`);
      error.statusCode = 400;
      throw error;
    }
    filter.type = type;
  }

  // 6. Difficulty filter
  if (difficulty) {
    const normalizedDifficulty = difficulty.toLowerCase();
    if (!VALID_DIFFICULTIES.has(normalizedDifficulty)) {
      const error = new Error(`Invalid difficulty '${difficulty}'. Must be easy, medium, or hard.`);
      error.statusCode = 400;
      throw error;
    }
    filter.difficulty = normalizedDifficulty;
  }

  // 7. Status filter (active/archived/failed/all)
  if (status) {
    const normalizedStatus = status.toLowerCase();
    if (!VALID_STATUSES.has(normalizedStatus)) {
      const error = new Error(`Invalid status '${status}'. Must be active, archived, failed, or all.`);
      error.statusCode = 400;
      throw error;
    }
    if (normalizedStatus !== 'all') {
      filter.status = normalizedStatus;
    }
  } else {
    filter.status = 'active';
  }

  // 8. Text search on question text
  if (search && typeof search === 'string' && search.trim().length > 0) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.questionText = { $regex: escaped, $options: 'i' };
  }

  // 9. Query Execution with stable ordering
  const skip = (pageNum - 1) * limitNum;

  const total = typeof Question.countDocuments === 'function'
    ? await Question.countDocuments(filter)
    : 0;

  let query = Question.find(filter);
  if (typeof query.sort === 'function') query = query.sort(sortOption);
  if (typeof query.skip === 'function') query = query.skip(skip);
  if (typeof query.limit === 'function') query = query.limit(limitNum);
  if (typeof query.lean === 'function') query = query.lean();

  const questions = await query;
  const count = typeof Question.countDocuments === 'function'
    ? total
    : (Array.isArray(questions) ? questions.length : 0);

  return {
    questions,
    pagination: {
      total: count,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(count / limitNum) || 1,
      hasMore: pageNum * limitNum < count,
    },
  };
};

/**
 * Retrieves a single question by ID, strictly enforcing user ownership.
 *
 * @param {string} userId - Authenticated user's ID
 * @param {string} questionId - Target Question ObjectId
 * @returns {Promise<Object>} The Question document
 */
export const getQuestionById = async (userId, questionId) => {
  if (!userId || !isValidObjectId(userId.toString())) {
    const error = new Error('Authentication required');
    error.statusCode = 401;
    throw error;
  }

  if (!isValidObjectId(questionId)) {
    const error = new Error('Invalid questionId format');
    error.statusCode = 400;
    throw error;
  }

  const question = await Question.findOne({ _id: questionId, userId: userId.toString() });

  if (!question) {
    const existingForOtherUser = typeof Question.findById === 'function'
      ? await Question.findById(questionId)
      : null;

    if (existingForOtherUser && existingForOtherUser.userId && existingForOtherUser.userId.toString() !== userId.toString()) {
      const error = new Error('Access denied: Unauthorized access to this question');
      error.statusCode = 403;
      throw error;
    }

    const error = new Error('Question not found');
    error.statusCode = 404;
    throw error;
  }

  return question;
};

/**
 * Retrieves paginated flashcards for the authenticated user, filtered by academic hierarchy,
 * difficulty, and status.
 *
 * @param {string} userId - Authenticated user's ID
 * @param {Object} queryOptions - Filters & pagination parameters
 * @returns {Promise<Object>} { flashcards, pagination }
 */
export const getFlashcards = async (userId, queryOptions = {}) => {
  if (!userId || !isValidObjectId(userId.toString())) {
    const error = new Error('Authentication required: Valid userId must be provided');
    error.statusCode = 401;
    throw error;
  }

  const {
    subjectId,
    unitId,
    topicId,
    materialId,
    difficulty,
    status,
    search,
    ids,
    page,
    limit,
    sort,
  } = queryOptions;

  // 1. Validate hierarchy parameters & ownership
  await validateHierarchyParams(userId, subjectId, unitId, topicId, materialId);

  // 2. Validate pagination & sorting
  const { pageNum, limitNum, sortOption } = validatePaginationAndSort(page, limit, sort);

  // 3. Parse batch IDs if provided
  const batchIds = parseBatchIds(ids);

  // 4. Build filter strictly scoped to authenticated user (immutable)
  const filter = {
    userId: userId.toString(),
  };

  if (subjectId) filter.subjectId = subjectId;
  if (unitId) filter.unitId = unitId;
  if (topicId) filter.topicId = topicId;
  if (materialId) filter.materialId = materialId;
  if (batchIds) filter._id = { $in: batchIds };

  // 5. Difficulty filter
  if (difficulty) {
    const normalizedDifficulty = difficulty.toLowerCase();
    if (!VALID_DIFFICULTIES.has(normalizedDifficulty)) {
      const error = new Error(`Invalid difficulty '${difficulty}'. Must be easy, medium, or hard.`);
      error.statusCode = 400;
      throw error;
    }
    filter.difficulty = normalizedDifficulty;
  }

  // 6. Status filter (active/archived/failed/all)
  if (status) {
    const normalizedStatus = status.toLowerCase();
    if (!VALID_STATUSES.has(normalizedStatus)) {
      const error = new Error(`Invalid status '${status}'. Must be active, archived, failed, or all.`);
      error.statusCode = 400;
      throw error;
    }
    if (normalizedStatus !== 'all') {
      filter.status = normalizedStatus;
    }
  } else {
    filter.status = 'active';
  }

  // 7. Text search on flashcard front or back
  if (search && typeof search === 'string' && search.trim().length > 0) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { front: { $regex: escaped, $options: 'i' } },
      { back: { $regex: escaped, $options: 'i' } },
    ];
  }

  // 8. Query Execution with stable ordering
  const skip = (pageNum - 1) * limitNum;

  const total = typeof Flashcard.countDocuments === 'function'
    ? await Flashcard.countDocuments(filter)
    : 0;

  let query = Flashcard.find(filter);
  if (typeof query.sort === 'function') query = query.sort(sortOption);
  if (typeof query.skip === 'function') query = query.skip(skip);
  if (typeof query.limit === 'function') query = query.limit(limitNum);
  if (typeof query.lean === 'function') query = query.lean();

  const flashcards = await query;
  const count = typeof Flashcard.countDocuments === 'function'
    ? total
    : (Array.isArray(flashcards) ? flashcards.length : 0);

  return {
    flashcards,
    pagination: {
      total: count,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(count / limitNum) || 1,
      hasMore: pageNum * limitNum < count,
    },
  };
};

/**
 * Retrieves a single flashcard by ID, strictly enforcing user ownership.
 *
 * @param {string} userId - Authenticated user's ID
 * @param {string} flashcardId - Target Flashcard ObjectId
 * @returns {Promise<Object>} The Flashcard document
 */
export const getFlashcardById = async (userId, flashcardId) => {
  if (!userId || !isValidObjectId(userId.toString())) {
    const error = new Error('Authentication required');
    error.statusCode = 401;
    throw error;
  }

  if (!isValidObjectId(flashcardId)) {
    const error = new Error('Invalid flashcardId format');
    error.statusCode = 400;
    throw error;
  }

  const flashcard = await Flashcard.findOne({ _id: flashcardId, userId: userId.toString() });

  if (!flashcard) {
    const existingForOtherUser = typeof Flashcard.findById === 'function'
      ? await Flashcard.findById(flashcardId)
      : null;

    if (existingForOtherUser && existingForOtherUser.userId && existingForOtherUser.userId.toString() !== userId.toString()) {
      const error = new Error('Access denied: Unauthorized access to this flashcard');
      error.statusCode = 403;
      throw error;
    }

    const error = new Error('Flashcard not found');
    error.statusCode = 404;
    throw error;
  }

  return flashcard;
};

export default {
  getQuestions,
  getQuestionById,
  getFlashcards,
  getFlashcardById,
};
