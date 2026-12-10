import {
  getTodaysRevision,
  startUnifiedRevisionSession,
  completeUnifiedRevisionSession,
} from '../services/revisionSessionService.js';

const getUserId = (req) => req.userId || req.user?._id || req.user?.id;

export const getTodaysRevisionController = async (req, res, next) => {
  try {
    const result = await getTodaysRevision(getUserId(req), {
      subjectId: req.query.subjectId,
      limit: req.query.limit,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

export const startUnifiedRevisionController = async (req, res, next) => {
  try {
    const result = await startUnifiedRevisionSession(getUserId(req), req.body);
    return res.status(201).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

export const completeUnifiedRevisionController = async (req, res, next) => {
  try {
    const result = await completeUnifiedRevisionSession(
      getUserId(req),
      req.params.sessionId,
      req.body,
    );
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

