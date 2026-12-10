import {
  startPracticeSession,
  getPracticeSession,
  submitPracticeAnswer,
  completePracticeSession,
} from '../services/practiceSessionService.js';

const userId = (req) => req.userId || req.user?._id || req.user?.id;

export const startPracticeSessionController = async (req, res, next) => {
  try {
    const session = await startPracticeSession(userId(req), req.body);
    return res.status(201).json({ success: true, ...session });
  } catch (error) {
    return next(error);
  }
};

export const getPracticeSessionController = async (req, res, next) => {
  try {
    const result = await getPracticeSession(userId(req), req.params.sessionId);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

export const submitPracticeAnswerController = async (req, res, next) => {
  try {
    const result = await submitPracticeAnswer(
      userId(req),
      req.params.sessionId,
      req.body.questionId,
      req.body.answer,
      req.body.timeTakenSeconds,
    );
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

export const completePracticeSessionController = async (req, res, next) => {
  try {
    const result = await completePracticeSession(userId(req), req.params.sessionId);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};
