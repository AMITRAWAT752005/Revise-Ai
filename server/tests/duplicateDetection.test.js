/**
 * duplicateDetection.test.js
 * FIX-05 — Phase 4F
 *
 * Tests scoped duplicate prevention, repeated generation handling,
 * academic hierarchy scoping, and clear results reporting.
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';

import {
  saveQuestion,
  saveFlashcard,
  buildDuplicateFilter,
} from '../src/services/contentPersistenceService.js';
import {
  persistGeneratedItems,
} from '../src/services/generationPersistenceService.js';
import { Question } from '../src/models/Question.js';
import { Flashcard } from '../src/models/Flashcard.js';
import { StudyMaterial } from '../src/models/StudyMaterial.js';
import { Subject } from '../src/models/Subject.js';
import { Unit } from '../src/models/Unit.js';
import { Topic } from '../src/models/Topic.js';

// ─── Test Identifiers ─────────────────────────────────────────────────────────

const validUserId    = new mongoose.Types.ObjectId().toString();
const otherUserId    = new mongoose.Types.ObjectId().toString();
const subjectId      = new mongoose.Types.ObjectId().toString();
const otherSubjectId = new mongoose.Types.ObjectId().toString();
const unitId         = new mongoose.Types.ObjectId().toString();
const topicId        = new mongoose.Types.ObjectId().toString();
const otherTopicId   = new mongoose.Types.ObjectId().toString();
const materialId     = new mongoose.Types.ObjectId().toString();
const chunkId        = new mongoose.Types.ObjectId().toString();

const sampleQuestionPayload = {
  userId: validUserId,
  subjectId,
  unitId,
  topicId,
  materialId,
  sourceChunks: [chunkId],
  type: 'MCQ',
  questionText: 'What is the function of the ribosome?',
  options: ['Lipid synthesis', 'Protein synthesis', 'DNA replication', 'Cell division'],
  correctAnswer: 'Protein synthesis',
  explanation: 'Ribosomes are the site of protein translation.',
  difficulty: 'medium',
  tags: ['biology', 'ribosome'],
  source: 'AI',
  aiMetadata: {
    promptId: 'prompt-dup-1',
    model: 'gemini-2.5-flash',
    generatedAt: new Date('2026-10-31T07:00:00.000Z'),
  },
  status: 'active',
};

const sampleFlashcardPayload = {
  userId: validUserId,
  subjectId,
  unitId,
  topicId,
  materialId,
  sourceChunks: [chunkId],
  front: 'What is mitochondria?',
  back: 'The powerhouse of the cell.',
  difficulty: 'easy',
  tags: ['biology'],
  source: 'AI',
  aiMetadata: {
    promptId: 'flashcard-dup-1',
    model: 'gemini-2.5-flash',
    generatedAt: new Date('2026-10-31T07:00:00.000Z'),
  },
  status: 'active',
};

const mockHierarchy = () => {
  mock.method(Subject, 'findById', async (id) => ({
    _id: id,
    userId: validUserId,
  }));
  mock.method(StudyMaterial, 'findById', async (id) => ({
    _id: id,
    userId: validUserId,
    subjectId,
    unitId,
    topicId,
  }));
  mock.method(Unit, 'findById', async (id) => ({
    _id: id,
    subjectId,
  }));
  mock.method(Topic, 'findById', async (id) => ({
    _id: id,
    unitId,
  }));
};

// ─── Suite 1: buildDuplicateFilter logic ──────────────────────────────────────

describe('buildDuplicateFilter — Scoped Hierarchy & Text Normalization', () => {
  it('correctly scopes to userId, subjectId, and materialId when unit/topic are absent', () => {
    const data = {
      userId: validUserId,
      subjectId,
      materialId,
    };
    const filter = buildDuplicateFilter(data, 'questionText', 'what is cpu?');

    assert.strictEqual(filter.userId, validUserId);
    assert.strictEqual(filter.subjectId, subjectId);
    assert.strictEqual(filter.materialId, materialId);
    assert.ok(filter.questionText instanceof Object);
    assert.strictEqual(filter.questionText.$options, 'i');
  });

  it('scopes to topicId via $or when topicId is present', () => {
    const data = {
      userId: validUserId,
      subjectId,
      topicId,
      materialId,
    };
    const filter = buildDuplicateFilter(data, 'questionText', 'what is cpu?');

    assert.strictEqual(filter.userId, validUserId);
    assert.strictEqual(filter.subjectId, subjectId);
    assert.ok(Array.isArray(filter.$or));
    assert.deepStrictEqual(filter.$or[0], { topicId });
    assert.deepStrictEqual(filter.$or[1], { materialId });
  });

  it('escapes regex special characters safely in question text', () => {
    const data = { userId: validUserId, subjectId };
    const trickyText = 'What is (x + y)*2 [formula]?';
    const filter = buildDuplicateFilter(data, 'questionText', trickyText);

    // Should create a valid RegExp without throwing SyntaxError
    const regex = new RegExp(filter.questionText.$regex, filter.questionText.$options);
    assert.ok(regex.test(trickyText));
    assert.ok(regex.test('what is (x + y)*2 [formula]?')); // case-insensitive
  });
});

// ─── Suite 2: Duplicate Prevention in saveQuestion ───────────────────────────

describe('saveQuestion — Duplicate Detection & Scope Safety', () => {
  beforeEach(() => {
    mock.restoreAll();
    mockHierarchy();
  });

  it('detects duplicate question, skips Question.create, and returns duplicate: true', async () => {
    const existingDoc = {
      _id: new mongoose.Types.ObjectId(),
      ...sampleQuestionPayload,
      status: 'archived', // Preserved existing status
      createdAt: new Date('2026-09-01'),
    };

    let findOneCalled = false;
    let createCalled = false;

    mock.method(Question, 'findOne', async (query) => {
      findOneCalled = true;
      assert.strictEqual(query.userId, validUserId);
      return existingDoc;
    });

    mock.method(Question, 'create', async () => {
      createCalled = true;
      return null;
    });

    const result = await saveQuestion(sampleQuestionPayload, validUserId);

    assert.strictEqual(findOneCalled, true);
    assert.strictEqual(createCalled, false, 'Question.create must NOT be called for duplicate');
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.duplicate, true);
    assert.strictEqual(result.status, 'duplicate');
    assert.strictEqual(result.data._id.toString(), existingDoc._id.toString());
    assert.strictEqual(result.data.status, 'archived', 'Existing status must be preserved');
  });

  it('detects duplicate with case-insensitive and trimmed text', async () => {
    const existingDoc = {
      _id: new mongoose.Types.ObjectId(),
      ...sampleQuestionPayload,
    };

    mock.method(Question, 'findOne', async () => existingDoc);
    const createSpy = mock.method(Question, 'create', async () => null);

    // Provide text with leading/trailing spaces and upper-case
    const modifiedPayload = {
      ...sampleQuestionPayload,
      questionText: '   WHAT IS THE FUNCTION OF THE RIBOSOME?   ',
    };

    const result = await saveQuestion(modifiedPayload, validUserId);

    assert.strictEqual(result.duplicate, true);
    assert.strictEqual(createSpy.mock.calls.length, 0);
  });

  it('saves new question when no existing duplicate is found', async () => {
    const newDoc = {
      _id: new mongoose.Types.ObjectId(),
      ...sampleQuestionPayload,
    };

    mock.method(Question, 'findOne', async () => null);
    const createSpy = mock.method(Question, 'create', async (payload) => ({
      ...payload,
      _id: newDoc._id,
    }));

    const result = await saveQuestion(sampleQuestionPayload, validUserId);

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.duplicate, false);
    assert.strictEqual(result.status, 'success');
    assert.strictEqual(createSpy.mock.calls.length, 1);
  });

  it('does NOT flag as duplicate if the existing question belongs to another user', async () => {
    // When Question.findOne query is constructed with userId, another user's question won't match
    let queriedUserId = null;
    mock.method(Question, 'findOne', async (query) => {
      queriedUserId = query.userId;
      return null; // Not found for this user
    });

    mock.method(Question, 'create', async (p) => ({ ...p, _id: new mongoose.Types.ObjectId() }));

    const result = await saveQuestion(sampleQuestionPayload, validUserId);
    assert.strictEqual(queriedUserId, validUserId);
    assert.strictEqual(result.duplicate, false);
  });

  it('handles concurrent insertion race condition (E11000) gracefully without 500 error', async () => {
    const existingDoc = {
      _id: new mongoose.Types.ObjectId(),
      ...sampleQuestionPayload,
    };

    let findCalls = 0;
    mock.method(Question, 'findOne', async () => {
      findCalls += 1;
      // First check in saveQuestion returns null (race condition window)
      if (findCalls === 1) return null;
      // Second check in catch block returns the concurrently-inserted record
      return existingDoc;
    });

    mock.method(Question, 'create', async () => {
      const err = new Error('E11000 duplicate key error collection');
      err.code = 11000;
      throw err;
    });

    const result = await saveQuestion(sampleQuestionPayload, validUserId);

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.duplicate, true);
    assert.strictEqual(result.status, 'duplicate');
    assert.strictEqual(result.data._id.toString(), existingDoc._id.toString());
  });
});

// ─── Suite 3: Duplicate Prevention in saveFlashcard ──────────────────────────

describe('saveFlashcard — Duplicate Detection & Scope Safety', () => {
  beforeEach(() => {
    mock.restoreAll();
    mockHierarchy();
  });

  it('detects duplicate flashcard, skips Flashcard.create, and returns duplicate: true', async () => {
    const existingDoc = {
      _id: new mongoose.Types.ObjectId(),
      ...sampleFlashcardPayload,
      status: 'active',
    };

    mock.method(Flashcard, 'findOne', async () => existingDoc);
    const createSpy = mock.method(Flashcard, 'create', async () => null);

    const result = await saveFlashcard(sampleFlashcardPayload, validUserId);

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.duplicate, true);
    assert.strictEqual(createSpy.mock.calls.length, 0);
    assert.strictEqual(result.data._id.toString(), existingDoc._id.toString());
  });

  it('saves new flashcard when no duplicate exists', async () => {
    mock.method(Flashcard, 'findOne', async () => null);
    const createSpy = mock.method(Flashcard, 'create', async (p) => ({
      ...p,
      _id: new mongoose.Types.ObjectId(),
    }));

    const result = await saveFlashcard(sampleFlashcardPayload, validUserId);

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.duplicate, false);
    assert.strictEqual(createSpy.mock.calls.length, 1);
  });
});

// ─── Suite 4: Repeated Generation Batch Outcome Reporting ────────────────────

describe('persistGeneratedItems — Detailed Reporting for Repeated Requests', () => {
  const sharedMeta = {
    userId: validUserId,
    subjectId,
    unitId,
    topicId,
    materialId,
    difficulty: 'medium',
    model: 'gemini-2.5-flash',
    promptId: 'gen-test-batch',
    generatedAt: new Date(),
  };

  it('reports clear results when repeated generation contains both new and duplicate content', async () => {
    const existingId1 = new mongoose.Types.ObjectId().toString();
    const existingId2 = new mongoose.Types.ObjectId().toString();
    const newId = new mongoose.Types.ObjectId().toString();

    const deps = {
      saveQuestion: async (payload) => {
        if (payload.questionText.includes('Existing Q1')) {
          return { success: true, duplicate: true, data: { _id: existingId1 } };
        }
        if (payload.questionText.includes('Existing Q2')) {
          return { success: true, duplicate: true, data: { _id: existingId2 } };
        }
        return { success: true, duplicate: false, data: { _id: newId } };
      },
      saveFlashcard: async () => ({ success: true, duplicate: false, data: { _id: new mongoose.Types.ObjectId() } }),
    };

    const items = [
      { type: 'MCQ', question: 'Existing Q1?', options: ['a','b','c','d'], answer: 'a', sourceChunkIds: [chunkId] },
      { type: 'MCQ', question: 'Brand New Q?',  options: ['a','b','c','d'], answer: 'b', sourceChunkIds: [chunkId] },
      { type: 'MCQ', question: 'Existing Q2?', options: ['a','b','c','d'], answer: 'c', sourceChunkIds: [chunkId] },
    ];

    const outcome = await persistGeneratedItems(items, sharedMeta, deps);

    assert.strictEqual(outcome.saved, 1, 'Only 1 item should be newly saved');
    assert.strictEqual(outcome.duplicates, 2, '2 items should be flagged duplicate');
    assert.strictEqual(outcome.skipped, 2, '2 items skipped');
    assert.strictEqual(outcome.failed, 0);

    // Verify IDs arrays
    assert.deepStrictEqual(outcome.savedIds, [newId]);
    assert.deepStrictEqual(outcome.duplicateIds, [existingId1, existingId2]);
    assert.deepStrictEqual(outcome.skippedIds, [existingId1, existingId2]);

    // Verify detailed summaries
    assert.strictEqual(outcome.savedItems.length, 1);
    assert.strictEqual(outcome.savedItems[0].text, 'Brand New Q?');

    assert.strictEqual(outcome.skippedItems.length, 2);
    assert.strictEqual(outcome.skippedItems[0].existingId, existingId1);
    assert.strictEqual(outcome.skippedItems[0].reason, 'duplicate');
    assert.strictEqual(outcome.skippedItems[1].existingId, existingId2);
  });

  it('handles completely duplicate repeated generation requests (0 saved, all skipped)', async () => {
    const existingId = new mongoose.Types.ObjectId().toString();
    const deps = {
      saveQuestion: async () => ({ success: true, duplicate: true, data: { _id: existingId } }),
      saveFlashcard: async () => ({ success: true, duplicate: true, data: { _id: existingId } }),
    };

    const items = [
      { type: 'MCQ',       question: 'Q1?', options: ['a','b','c','d'], answer: 'a', sourceChunkIds: [chunkId] },
      { type: 'Flashcard', front: 'F1?',    back: 'B1',                               sourceChunkIds: [chunkId] },
    ];

    const outcome = await persistGeneratedItems(items, sharedMeta, deps);

    assert.strictEqual(outcome.saved, 0);
    assert.strictEqual(outcome.duplicates, 2);
    assert.strictEqual(outcome.skipped, 2);
    assert.strictEqual(outcome.savedIds.length, 0);
    assert.strictEqual(outcome.duplicateIds.length, 2);
    assert.strictEqual(outcome.skippedItems.length, 2);
  });

  it('handles in-batch identical questions by saving the first and skipping the second', async () => {
    const savedInMockDb = new Set();
    const docMap = new Map();

    const deps = {
      saveQuestion: async (payload) => {
        const text = payload.questionText;
        if (savedInMockDb.has(text)) {
          return { success: true, duplicate: true, data: { _id: docMap.get(text) } };
        }
        const newId = new mongoose.Types.ObjectId().toString();
        savedInMockDb.add(text);
        docMap.set(text, newId);
        return { success: true, duplicate: false, data: { _id: newId } };
      },
    };

    // LLM returned the exact same question twice in one generation response
    const items = [
      { type: 'MCQ', question: 'What is DNA?', options: ['a','b','c','d'], answer: 'a', sourceChunkIds: [chunkId] },
      { type: 'MCQ', question: 'What is DNA?', options: ['a','b','c','d'], answer: 'a', sourceChunkIds: [chunkId] },
    ];

    const outcome = await persistGeneratedItems(items, sharedMeta, deps);

    assert.strictEqual(outcome.saved, 1, 'First identical question should be saved');
    assert.strictEqual(outcome.duplicates, 1, 'Second identical question should be skipped as duplicate');
    assert.strictEqual(outcome.skipped, 1);
    assert.strictEqual(outcome.savedIds.length, 1);
    assert.strictEqual(outcome.duplicateIds.length, 1);
    assert.strictEqual(outcome.savedIds[0], outcome.duplicateIds[0]);
  });
});

