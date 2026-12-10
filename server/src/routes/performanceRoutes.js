import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import {
  getPerformanceOverviewController,
  getSubjectPerformanceController,
  getTopicPerformanceController,
} from '../controllers/performanceController.js';

const router = Router();

router.use(authenticateToken);
router.get('/', getPerformanceOverviewController);
router.get('/subjects/:subjectId', getSubjectPerformanceController);
router.get('/topics/:topicId', getTopicPerformanceController);

export default router;

