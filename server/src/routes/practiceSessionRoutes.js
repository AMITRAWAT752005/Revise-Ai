import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import {
  startPracticeSessionController,
  getPracticeSessionController,
  submitPracticeAnswerController,
  completePracticeSessionController,
} from '../controllers/practiceSessionController.js';

const router = Router();

router.use(authenticateToken);
router.post('/', startPracticeSessionController);
router.get('/:sessionId', getPracticeSessionController);
router.post('/:sessionId/answers', submitPracticeAnswerController);
router.post('/:sessionId/complete', completePracticeSessionController);

export default router;
