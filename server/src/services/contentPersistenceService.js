import mongoose from 'mongoose';
import { Question } from '../models/Question.js';
import { Flashcard } from '../models/Flashcard.js';
import { StudyMaterial } from '../models/StudyMaterial.js';
import { Subject } from '../models/Subject.js';
import { Unit } from '../models/Unit.js';
import { Topic } from '../models/Topic.js';

const normalizeText = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const escapeRegex = (str) => (typeof str === 'string' ? str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '');

/**
 * Constructs a scoped duplicate detection query for Question or Flashcard.
 *
 * Scopes strictly to:
 * - Authenticated userId (user data isolation)
 * - subjectId (when present in payload)
 * - Academic hierarchy:
 *   If topicId is present -> checks matching topicId OR matching materialId within the subject.
 *   Else if unitId is present -> checks matching unitId OR matching materialId within the subject.
 *   Else -> checks matching materialId within the subject.
 * - Normalized text field (case-insensitive regex with exact string match).
 *
 * @param {Object} data - Content payload
 * @param {string} textKey - 'questionText' for Questions, 'front' for Flashcards
 * @param {string} normalizedText - Trimmed lowercase text
 * @returns {Object} MongoDB filter query
 */
export const buildDuplicateFilter = (data, textKey, normalizedText) => {
  const filter = {
    userId: data.userId,
    [textKey]: { $regex: `^${escapeRegex(normalizedText)}$`, $options: 'i' },
  };

  if (data.subjectId) {
    filter.subjectId = data.subjectId;
  }

  if (data.topicId) {
    filter.$or = [
      { topicId: data.topicId },
      ...(data.materialId ? [{ materialId: data.materialId }] : []),
    ];
  } else if (data.unitId) {
    filter.$or = [
      { unitId: data.unitId },
      ...(data.materialId ? [{ materialId: data.materialId }] : []),
    ];
  } else if (data.materialId) {
    filter.materialId = data.materialId;
  }

  return filter;
};

const createPersistenceError = (message, code = 'PERSISTENCE_ERROR', statusCode = 400) => ({
  success: false,
  duplicate: false,
  status: 'error',
  data: null,
  error: {
    message,
    code,
    statusCode,
  },
  errorMessage: message,
});

const createSuccessResponse = (document, duplicate = false) => ({
  success: true,
  duplicate,
  status: duplicate ? 'duplicate' : 'success',
  data: document,
  error: null,
  errorMessage: null,
});

const validateHierarchy = async ({ userId, subjectId, unitId, topicId, materialId }) => {
  const subject = await Subject.findById(subjectId);
  if (!subject) {
    throw createPersistenceError('Subject not found.', 'SUBJECT_NOT_FOUND', 404);
  }
  if (subject.userId.toString() !== userId.toString()) {
    throw createPersistenceError('Unauthorized subject access.', 'UNAUTHORIZED_SUBJECT', 403);
  }

  const material = await StudyMaterial.findById(materialId);
  if (!material) {
    throw createPersistenceError('Study material not found.', 'MATERIAL_NOT_FOUND', 404);
  }
  if (material.userId.toString() !== userId.toString()) {
    throw createPersistenceError('Unauthorized material access.', 'UNAUTHORIZED_MATERIAL', 403);
  }
  if (material.subjectId && material.subjectId.toString() !== subjectId.toString()) {
    throw createPersistenceError('Material does not belong to the specified subject.', 'INVALID_SUBJECT_HIERARCHY', 400);
  }

  if (unitId) {
    if (!mongoose.Types.ObjectId.isValid(unitId)) {
      throw createPersistenceError('Invalid unitId format.', 'INVALID_UNIT_ID', 400);
    }
    const unit = await Unit.findById(unitId);
    if (!unit) {
      throw createPersistenceError('Unit not found.', 'UNIT_NOT_FOUND', 404);
    }
    if (unit.subjectId.toString() !== subjectId.toString()) {
      throw createPersistenceError('Unit does not belong to the specified subject.', 'INVALID_UNIT_HIERARCHY', 400);
    }
    if (material.unitId && material.unitId.toString() !== unitId.toString()) {
      throw createPersistenceError('Material unit mismatch.', 'MATERIAL_UNIT_MISMATCH', 400);
    }
  }

  if (topicId) {
    if (!mongoose.Types.ObjectId.isValid(topicId)) {
      throw createPersistenceError('Invalid topicId format.', 'INVALID_TOPIC_ID', 400);
    }
    const topic = await Topic.findById(topicId);
    if (!topic) {
      throw createPersistenceError('Topic not found.', 'TOPIC_NOT_FOUND', 404);
    }
    if (!unitId) {
      throw createPersistenceError('topicId requires unitId.', 'TOPIC_REQUIRES_UNIT', 400);
    }
    if (topic.unitId.toString() !== unitId.toString()) {
      throw createPersistenceError('Topic does not belong to the specified unit.', 'INVALID_TOPIC_HIERARCHY', 400);
    }
    if (material.topicId && material.topicId.toString() !== topicId.toString()) {
      throw createPersistenceError('Material topic mismatch.', 'MATERIAL_TOPIC_MISMATCH', 400);
    }
  }

  if (material.unitId && !unitId) {
    throw createPersistenceError('Material hierarchy requires unitId when unit exists.', 'MISSING_UNIT_ID', 400);
  }

  if (material.topicId && !topicId) {
    throw createPersistenceError('Material hierarchy requires topicId when topic exists.', 'MISSING_TOPIC_ID', 400);
  }
};

export const saveQuestion = async (data, authenticatedUserId) => {
  try {
    if (!data || typeof data !== 'object') {
      return createPersistenceError('Question payload must be an object.', 'INVALID_PAYLOAD', 400);
    }

    if (authenticatedUserId !== data.userId) {
      const error = createPersistenceError('Unauthorized user access', 'USER_ID_MISMATCH', 403);
      error.status = 'error';
      return error;
    }

    const material = await StudyMaterial.findById(data.materialId);
    if (!material || material.userId.toString() !== data.userId.toString()) {
      return createPersistenceError('Unauthorized material access', 'UNAUTHORIZED_MATERIAL', 403);
    }

    await validateHierarchy({
      userId: data.userId,
      subjectId: data.subjectId,
      unitId: data.unitId,
      topicId: data.topicId,
      materialId: data.materialId,
    });

    const questionTextToSave =
      data.questionText ||
      data.question ||
      data.statement ||
      data.statementWithMistake ||
      data.scenario ||
      data.front;

    const normalizedText = normalizeText(questionTextToSave);
    const duplicateFilter = buildDuplicateFilter(data, 'questionText', normalizedText);
    const existing = await Question.findOne(duplicateFilter);

    if (existing) {
      return createSuccessResponse(existing, true);
    }

    const payloadToSave = {
      ...data,
      questionText: questionTextToSave,
      ...(!data.sourceChunks && Array.isArray(data.sourceChunkIds) ? { sourceChunks: data.sourceChunkIds } : {}),
    };

    const created = await Question.create(payloadToSave);
    return createSuccessResponse(created, false);
  } catch (err) {
    if (err && err.status === 'error' && err.error) {
      return err;
    }

    // Handle concurrent insertion race condition (Mongo duplicate key error E11000)
    if (err && (err.code === 11000 || (err.name === 'MongoServerError' && err.code === 11000))) {
      try {
        const questionTextToSave =
          data?.questionText ||
          data?.question ||
          data?.statement ||
          data?.statementWithMistake ||
          data?.scenario ||
          data?.front;
        const duplicateFilter = buildDuplicateFilter(data, 'questionText', normalizeText(questionTextToSave));
        const existingRecord = await Question.findOne(duplicateFilter);
        if (existingRecord) {
          return createSuccessResponse(existingRecord, true);
        }
      } catch {
        // Fall through to error
      }
    }

    return createPersistenceError(err && err.message ? err.message : 'Failed to save question', 'QUESTION_SAVE_FAILED', 500);
  }
};

export const saveFlashcard = async (data, authenticatedUserId) => {
  try {
    if (!data || typeof data !== 'object') {
      return createPersistenceError('Flashcard payload must be an object.', 'INVALID_PAYLOAD', 400);
    }

    if (authenticatedUserId !== data.userId) {
      const error = createPersistenceError('Unauthorized user access', 'USER_ID_MISMATCH', 403);
      error.status = 'error';
      return error;
    }

    const material = await StudyMaterial.findById(data.materialId);
    if (!material || material.userId.toString() !== data.userId.toString()) {
      return createPersistenceError('Unauthorized material access', 'UNAUTHORIZED_MATERIAL', 403);
    }

    await validateHierarchy({
      userId: data.userId,
      subjectId: data.subjectId,
      unitId: data.unitId,
      topicId: data.topicId,
      materialId: data.materialId,
    });

    const frontToSave = data.front || data.questionText || data.question;
    const normalizedFront = normalizeText(frontToSave);
    const duplicateFilter = buildDuplicateFilter(data, 'front', normalizedFront);
    const existing = await Flashcard.findOne(duplicateFilter);

    if (existing) {
      return createSuccessResponse(existing, true);
    }

    const payloadToSave = {
      ...data,
      front: frontToSave,
      ...(!data.sourceChunks && Array.isArray(data.sourceChunkIds) ? { sourceChunks: data.sourceChunkIds } : {}),
    };

    const created = await Flashcard.create(payloadToSave);
    return createSuccessResponse(created, false);
  } catch (err) {
    if (err && err.status === 'error' && err.error) {
      return err;
    }

    // Handle concurrent insertion race condition (Mongo duplicate key error E11000)
    if (err && (err.code === 11000 || (err.name === 'MongoServerError' && err.code === 11000))) {
      try {
        const frontToSave = data?.front || data?.questionText || data?.question;
        const duplicateFilter = buildDuplicateFilter(data, 'front', normalizeText(frontToSave));
        const existingRecord = await Flashcard.findOne(duplicateFilter);
        if (existingRecord) {
          return createSuccessResponse(existingRecord, true);
        }
      } catch {
        // Fall through to error
      }
    }

    return createPersistenceError(err && err.message ? err.message : 'Failed to save flashcard', 'FLASHCARD_SAVE_FAILED', 500);
  }
};
