import * as contentRetrievalService from '../services/contentRetrievalService.js';
import { saveQuestion } from '../services/contentPersistenceService.js';

const getUserId = (req) => req.userId || req.user?._id || req.user?.id;

const getSaveStatus = (result) => {
  if (result.success) return result.duplicate ? 200 : 201;
  return result.error?.statusCode || 500;
};

const saveQuestionPayload = async (payload, userId) => (
  saveQuestion(
    {
      ...payload,
      userId: userId.toString(),
    },
    userId.toString(),
  )
);

/**
 * Persist one generated or manually authored question.
 * Route: POST /api/questions
 */
export const saveQuestionController = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const result = await saveQuestionPayload(req.body, userId);
    return res.status(getSaveStatus(result)).json(result);
  } catch (error) {
    return next(error);
  }
};

/**
 * Persist multiple questions independently.
 * Route: POST /api/questions/batch
 */
export const saveQuestionsController = async (req, res, next) => {
  try {
    if (req.body?.ids || req.query?.ids) {
      return batchGetQuestionsController(req, res, next);
    }

    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const questions = Array.isArray(req.body?.questions) ? req.body.questions : req.body;
    if (!Array.isArray(questions) || questions.length === 0 || questions.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'questions must be a non-empty array with at most 50 items.',
      });
    }

    const results = [];
    for (const question of questions) {
      results.push(await saveQuestionPayload(question, userId));
    }

    const saved = results.filter((result) => result.success && !result.duplicate).length;
    const duplicates = results.filter((result) => result.success && result.duplicate).length;
    const failed = results.length - saved - duplicates;
    return res.status(failed > 0 && saved === 0 && duplicates === 0 ? 400 : 200).json({
      success: failed === 0,
      count: results.length,
      saved,
      duplicates,
      failed,
      results,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Controller to retrieve paginated questions for the authenticated user.
 * Supports filtering by subjectId, unitId, topicId, materialId, type, difficulty, status, search, ids.
 * Route: GET /api/questions
 */
export const getQuestionsController = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const result = await contentRetrievalService.getQuestions(userId.toString(), req.query);

    return res.status(200).json({
      success: true,
      questions: result.questions,
      pagination: result.pagination,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Controller to retrieve a batch of questions by IDs for the authenticated user.
 * Route: POST /api/questions/batch
 */
export const batchGetQuestionsController = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const ids = req.body?.ids || req.query?.ids;
    if (!ids) {
      return res.status(400).json({
        success: false,
        message: 'ids array or comma-separated list is required for batch retrieval.',
      });
    }

    const result = await contentRetrievalService.getQuestions(userId.toString(), {
      ids,
      status: req.body?.status || req.query?.status || 'all',
      limit: 100,
    });

    return res.status(200).json({
      success: true,
      questions: result.questions,
      pagination: result.pagination,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Controller to retrieve a single question by ID.
 * Route: GET /api/questions/:questionId
 */
export const getQuestionByIdController = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const question = await contentRetrievalService.getQuestionById(
      userId.toString(),
      req.params.questionId
    );

    return res.status(200).json({
      success: true,
      question,
      data: question,
    });
  } catch (error) {
    return next(error);
  }
};

export default {
  saveQuestionController,
  saveQuestionsController,
  getQuestionsController,
  getQuestionByIdController,
  batchGetQuestionsController,
};
