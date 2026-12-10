import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import {
  saveQuestionController,
  saveQuestionsController,
  getQuestionsController,
  getQuestionByIdController,
  batchGetQuestionsController,
} from '../controllers/questionController.js';

const router = Router();

// Enforce authentication across all question retrieval endpoints
router.use(authenticateToken);

router.post('/', saveQuestionController);
router.post('/batch', saveQuestionsController);

/**
 * GET /api/questions
 * Supports query params: subjectId, unitId, topicId, materialId, type, difficulty, status, search, ids, page, limit, sort
 */
router.get('/', getQuestionsController);

/**
 * POST /api/questions/batch
 * Retrieves a batch of questions by IDs
 */
/**
 * GET /api/questions/subject/:subjectId
 * Convenience route to query by subject directly in the path
 */
router.get('/subject/:subjectId', (req, res, next) => {
  req.query.subjectId = req.params.subjectId;
  return getQuestionsController(req, res, next);
});

/**
 * GET /api/questions/:questionId
 * Retrieves a single question by ID
 */
router.get('/:questionId', getQuestionByIdController);

export default router;
