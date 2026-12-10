import * as contentRetrievalService from '../services/contentRetrievalService.js';
import { saveFlashcard } from '../services/contentPersistenceService.js';

const getUserId = (req) => req.userId || req.user?._id || req.user?.id;

const getSaveStatus = (result) => {
  if (result.success) return result.duplicate ? 200 : 201;
  return result.error?.statusCode || 500;
};

const saveFlashcardPayload = async (payload, userId) => (
  saveFlashcard(
    {
      ...payload,
      userId: userId.toString(),
    },
    userId.toString(),
  )
);

/**
 * Persist one generated or manually authored flashcard.
 * Route: POST /api/flashcards
 */
export const saveFlashcardController = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const result = await saveFlashcardPayload(req.body, userId);
    return res.status(getSaveStatus(result)).json(result);
  } catch (error) {
    return next(error);
  }
};

/**
 * Persist multiple flashcards independently.
 * Route: POST /api/flashcards/batch
 */
export const saveFlashcardsController = async (req, res, next) => {
  try {
    if (req.body?.ids || req.query?.ids) {
      return batchGetFlashcardsController(req, res, next);
    }

    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const flashcards = Array.isArray(req.body?.flashcards) ? req.body.flashcards : req.body;
    if (!Array.isArray(flashcards) || flashcards.length === 0 || flashcards.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'flashcards must be a non-empty array with at most 50 items.',
      });
    }

    const results = [];
    for (const flashcard of flashcards) {
      results.push(await saveFlashcardPayload(flashcard, userId));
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
 * Controller to retrieve paginated flashcards for the authenticated user.
 * Supports filtering by subjectId, unitId, topicId, materialId, difficulty, status, search, ids.
 * Route: GET /api/flashcards
 */
export const getFlashcardsController = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const result = await contentRetrievalService.getFlashcards(userId.toString(), req.query);

    return res.status(200).json({
      success: true,
      flashcards: result.flashcards,
      pagination: result.pagination,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Controller to retrieve a batch of flashcards by IDs for the authenticated user.
 * Route: POST /api/flashcards/batch
 */
export const batchGetFlashcardsController = async (req, res, next) => {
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

    const result = await contentRetrievalService.getFlashcards(userId.toString(), {
      ids,
      status: req.body?.status || req.query?.status || 'all',
      limit: 100,
    });

    return res.status(200).json({
      success: true,
      flashcards: result.flashcards,
      pagination: result.pagination,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Controller to retrieve a single flashcard by ID.
 * Route: GET /api/flashcards/:flashcardId
 */
export const getFlashcardByIdController = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Access token missing or invalid.',
      });
    }

    const flashcard = await contentRetrievalService.getFlashcardById(
      userId.toString(),
      req.params.flashcardId
    );

    return res.status(200).json({
      success: true,
      flashcard,
      data: flashcard,
    });
  } catch (error) {
    return next(error);
  }
};

export default {
  saveFlashcardController,
  saveFlashcardsController,
  getFlashcardsController,
  getFlashcardByIdController,
  batchGetFlashcardsController,
};
