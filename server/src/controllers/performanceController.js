import { getPerformanceAnalytics } from '../services/performanceService.js';

const getUserId = (req) => req.userId || req.user?._id || req.user?.id;

export const getPerformanceOverviewController = async (req, res, next) => {
  try {
    const analytics = await getPerformanceAnalytics(getUserId(req), {
      subjectId: req.query.subjectId,
      topicId: req.query.topicId,
      weakThreshold: req.query.weakThreshold,
    });
    return res.status(200).json({ success: true, ...analytics });
  } catch (error) {
    return next(error);
  }
};

export const getSubjectPerformanceController = async (req, res, next) => {
  try {
    const analytics = await getPerformanceAnalytics(getUserId(req), {
      subjectId: req.params.subjectId,
      weakThreshold: req.query.weakThreshold,
    });
    return res.status(200).json({ success: true, ...analytics });
  } catch (error) {
    return next(error);
  }
};

export const getTopicPerformanceController = async (req, res, next) => {
  try {
    const analytics = await getPerformanceAnalytics(getUserId(req), {
      topicId: req.params.topicId,
      weakThreshold: req.query.weakThreshold,
    });
    return res.status(200).json({ success: true, ...analytics });
  } catch (error) {
    return next(error);
  }
};

