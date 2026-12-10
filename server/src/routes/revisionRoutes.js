import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import {
  getTodaysRevisionController,
  startUnifiedRevisionController,
  completeUnifiedRevisionController,
} from '../controllers/revisionController.js';

const router = Router();

router.use(authenticateToken);
router.get('/today', getTodaysRevisionController);
router.post('/sessions', startUnifiedRevisionController);
router.post('/sessions/:sessionId/complete', completeUnifiedRevisionController);

export default router;

