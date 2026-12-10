import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import {
  saveFlashcardController,
  saveFlashcardsController,
  getFlashcardsController,
  getFlashcardByIdController,
  batchGetFlashcardsController,
} from '../controllers/flashcardController.js';

const router = Router();

// Enforce authentication across all flashcard retrieval endpoints
router.use(authenticateToken);

router.post('/', saveFlashcardController);
router.post('/batch', saveFlashcardsController);

/**
 * GET /api/flashcards
 * Supports query params: subjectId, unitId, topicId, materialId, difficulty, status, search, ids, page, limit, sort
 */
router.get('/', getFlashcardsController);

/**
 * POST /api/flashcards/batch
 * Retrieves a batch of flashcards by IDs
 */
/**
 * GET /api/flashcards/subject/:subjectId
 * Convenience route to query by subject directly in the path
 */
router.get('/subject/:subjectId', (req, res, next) => {
  req.query.subjectId = req.params.subjectId;
  return getFlashcardsController(req, res, next);
});

/**
 * GET /api/flashcards/:flashcardId
 * Retrieves a single flashcard by ID
 */
router.get('/:flashcardId', getFlashcardByIdController);

export default router;
