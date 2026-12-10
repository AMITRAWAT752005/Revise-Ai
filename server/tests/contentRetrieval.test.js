/**
 * contentRetrieval.test.js
 * Combined Phase 4F: FIX-06 & FIX-07 Question and Flashcard Retrieval Tests
 *
 * Covers:
 * 1. Filtering by subjectId, unitId, topicId, type, difficulty, status, search
 * 2. Combined filters in single query
 * 3. Pagination boundaries, limits, stable ordering
 * 4. Active/archived content filtering
 * 5. Batch retrieval (GET ?ids=... and POST /batch)
 * 6. Query parameter validation (invalid page, limit, sort, enums, hierarchy dependencies)
 * 7. User ownership immutability (overriding userId prevented)
 * 8. Controller response contracts and error handling
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';

import {
  getQuestions,
  getQuestionById,
  getFlashcards,
  getFlashcardById,
} from '../src/services/contentRetrievalService.js';
import {
  getQuestionsController,
  getQuestionByIdController,
  batchGetQuestionsController,
} from '../src/controllers/questionController.js';
import {
  getFlashcardsController,
  getFlashcardByIdController,
  batchGetFlashcardsController,
} from '../src/controllers/flashcardController.js';
import { Question } from '../src/models/Question.js';
import { Flashcard } from '../src/models/Flashcard.js';
import { Subject } from '../src/models/Subject.js';
import { Unit } from '../src/models/Unit.js';
import { Topic } from '../src/models/Topic.js';

// ─── Shared Mock Identifiers ──────────────────────────────────────────────────

const userA        = new mongoose.Types.ObjectId().toString();
const userB        = new mongoose.Types.ObjectId().toString();
const subjectId    = new mongoose.Types.ObjectId().toString();
const otherSubject = new mongoose.Types.ObjectId().toString();
const unitId       = new mongoose.Types.ObjectId().toString();
const topicId      = new mongoose.Types.ObjectId().toString();
const materialId   = new mongoose.Types.ObjectId().toString();
const chunkId      = new mongoose.Types.ObjectId().toString();

const sampleMCQ = {
  _id: new mongoose.Types.ObjectId(),
  userId: userA,
  subjectId,
  unitId,
  topicId,
  materialId,
  sourceChunks: [chunkId],
  type: 'MCQ',
  questionText: 'What is a process in OS?',
  options: ['A program in execution', 'A static file on disk', 'A hardware cable', 'A compiler'],
  correctAnswer: 'A program in execution',
  explanation: 'A process is an active program with allocated resources.',
  difficulty: 'easy',
  tags: ['os', 'processes'],
  source: 'AI',
  status: 'active',
  createdAt: new Date('2026-10-31T06:00:00.000Z'),
};

const sampleFlashcard = {
  _id: new mongoose.Types.ObjectId(),
  userId: userA,
  subjectId,
  unitId,
  topicId,
  materialId,
  sourceChunks: [chunkId],
  type: 'Flashcard',
  front: 'What is Semaphore?',
  back: 'A synchronization variable used to manage concurrent resource access.',
  difficulty: 'medium',
  tags: ['os', 'synchronization'],
  source: 'AI',
  status: 'active',
  createdAt: new Date('2026-10-31T06:05:00.000Z'),
};

const mockHierarchy = () => {
  mock.method(Subject, 'findById', async (id) => {
    if (id.toString() === subjectId) return { _id: id, userId: userA };
    if (id.toString() === otherSubject) return { _id: id, userId: userB };
    return null;
  });
  mock.method(Unit, 'findById', async (id) => ({
    _id: id,
    subjectId,
  }));
  mock.method(Topic, 'findById', async (id) => ({
    _id: id,
    unitId,
  }));
};

// ─── Suite 1: Question Retrieval Service ──────────────────────────────────────

describe('getQuestions — Content Retrieval Service', () => {
  beforeEach(() => {
    mock.restoreAll();
    mockHierarchy();
  });

  it('retrieves questions filtered by userId and subjectId', async () => {
    let capturedFilter = null;
    mock.method(Question, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 1;
    });
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ],
          }),
        }),
      }),
    }));

    const result = await getQuestions(userA, { subjectId, page: 1, limit: 10 });

    assert.strictEqual(capturedFilter.userId, userA);
    assert.strictEqual(capturedFilter.subjectId, subjectId);
    assert.strictEqual(capturedFilter.status, 'active');
    assert.strictEqual(result.questions.length, 1);
    assert.strictEqual(result.questions[0].questionText, 'What is a process in OS?');
    assert.strictEqual(result.pagination.total, 1);
    assert.strictEqual(result.pagination.totalPages, 1);
    assert.strictEqual(result.pagination.hasMore, false);
  });

  it('returns empty results when user has no matching questions', async () => {
    mock.method(Question, 'countDocuments', async () => 0);
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [],
          }),
        }),
      }),
    }));

    const result = await getQuestions(userA, { subjectId });

    assert.strictEqual(result.questions.length, 0);
    assert.strictEqual(result.pagination.total, 0);
    assert.strictEqual(result.pagination.hasMore, false);
  });

  it('filters by content type, difficulty, and status', async () => {
    let capturedFilter = null;
    mock.method(Question, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 1;
    });
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ],
          }),
        }),
      }),
    }));

    await getQuestions(userA, {
      type: 'MCQ',
      difficulty: 'easy',
      status: 'archived',
    });

    assert.strictEqual(capturedFilter.type, 'MCQ');
    assert.strictEqual(capturedFilter.difficulty, 'easy');
    assert.strictEqual(capturedFilter.status, 'archived');
  });

  it('rejects invalid ObjectId formats with HTTP 400', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { subjectId: 'bad-id' }),
      (err) => err.statusCode === 400 && err.message.includes('Invalid subjectId format')
    );

    await assert.rejects(
      async () => getQuestions(userA, { topicId: '123' }),
      (err) => err.statusCode === 400 && err.message.includes('Invalid topicId format')
    );
  });

  it('rejects invalid type or difficulty with HTTP 400', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { type: 'NonExistentType' }),
      (err) => err.statusCode === 400 && err.message.includes('Invalid question type')
    );

    await assert.rejects(
      async () => getQuestions(userA, { difficulty: 'extreme' }),
      (err) => err.statusCode === 400 && err.message.includes('Invalid difficulty')
    );
  });

  it('rejects unauthorized access when subjectId belongs to another user (403)', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { subjectId: otherSubject }),
      (err) => err.statusCode === 403 && err.message.includes('Unauthorized')
    );
  });
});

// ─── Suite 2: FIX-07 Combined Filters & Hierarchy Integrity ──────────────────

describe('getQuestions & getFlashcards — FIX-07 Combined Filters', () => {
  beforeEach(() => {
    mock.restoreAll();
    mockHierarchy();
  });

  it('applies combined filters (subjectId + unitId + topicId + type + difficulty + status)', async () => {
    let capturedFilter = null;
    let capturedSort = null;
    mock.method(Question, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 1;
    });
    mock.method(Question, 'find', () => ({
      sort: (sortOpt) => {
        capturedSort = sortOpt;
        return {
          skip: () => ({
            limit: () => ({
              lean: async () => [sampleMCQ],
            }),
          }),
        };
      },
    }));

    const result = await getQuestions(userA, {
      subjectId,
      unitId,
      topicId,
      type: 'MCQ',
      difficulty: 'easy',
      status: 'active',
      sort: 'newest',
      page: 1,
      limit: 10,
    });

    assert.strictEqual(capturedFilter.userId, userA);
    assert.strictEqual(capturedFilter.subjectId, subjectId);
    assert.strictEqual(capturedFilter.unitId, unitId);
    assert.strictEqual(capturedFilter.topicId, topicId);
    assert.strictEqual(capturedFilter.type, 'MCQ');
    assert.strictEqual(capturedFilter.difficulty, 'easy');
    assert.strictEqual(capturedFilter.status, 'active');
    // Stable ordering check
    assert.deepStrictEqual(capturedSort, { createdAt: -1, _id: -1 });
    assert.strictEqual(result.questions.length, 1);
  });

  it('enforces hierarchy dependency: topicId requires unitId', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { topicId }),
      (err) => err.statusCode === 400 && err.message.includes('unitId is required when topicId is provided')
    );
  });

  it('enforces hierarchy dependency: unitId requires subjectId', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { unitId }),
      (err) => err.statusCode === 400 && err.message.includes('subjectId is required when unitId is provided')
    );
  });

  it('supports status=all to retrieve both active and archived content', async () => {
    let capturedFilter = null;
    mock.method(Question, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 2;
    });
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ],
          }),
        }),
      }),
    }));

    await getQuestions(userA, { status: 'all' });
    assert.strictEqual(capturedFilter.status, undefined, 'status=all should omit status filter');
  });

  it('rejects invalid status option with 400', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { status: 'deleted' }),
      (err) => err.statusCode === 400 && err.message.includes('Invalid status')
    );
  });

  it('prevents user ownership filter override via queryOptions', async () => {
    let capturedFilter = null;
    mock.method(Question, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 0;
    });
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [],
          }),
        }),
      }),
    }));

    // Attacker passes another userId in queryOptions
    await getQuestions(userA, { userId: userB });
    assert.strictEqual(capturedFilter.userId, userA, 'userId must be anchored to authenticated userA');
  });
});

// ─── Suite 3: FIX-07 Pagination Boundaries & Stable Ordering ──────────────────

describe('Pagination Boundaries & Stable Ordering — FIX-07', () => {
  beforeEach(() => {
    mock.restoreAll();
  });

  it('handles first page pagination boundary with hasMore: true', async () => {
    mock.method(Question, 'countDocuments', async () => 12);
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ, sampleMCQ, sampleMCQ, sampleMCQ, sampleMCQ],
          }),
        }),
      }),
    }));

    const result = await getQuestions(userA, { page: 1, limit: 5 });

    assert.strictEqual(result.pagination.total, 12);
    assert.strictEqual(result.pagination.page, 1);
    assert.strictEqual(result.pagination.limit, 5);
    assert.strictEqual(result.pagination.totalPages, 3);
    assert.strictEqual(result.pagination.hasMore, true);
    assert.strictEqual(result.questions.length, 5);
  });

  it('handles last page pagination boundary with hasMore: false', async () => {
    mock.method(Question, 'countDocuments', async () => 12);
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ, sampleMCQ],
          }),
        }),
      }),
    }));

    const result = await getQuestions(userA, { page: 3, limit: 5 });

    assert.strictEqual(result.pagination.page, 3);
    assert.strictEqual(result.pagination.hasMore, false);
    assert.strictEqual(result.questions.length, 2);
  });

  it('handles page beyond total boundary cleanly returning empty array', async () => {
    mock.method(Question, 'countDocuments', async () => 12);
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [],
          }),
        }),
      }),
    }));

    const result = await getQuestions(userA, { page: 5, limit: 5 });

    assert.strictEqual(result.pagination.page, 5);
    assert.strictEqual(result.pagination.hasMore, false);
    assert.strictEqual(result.questions.length, 0);
  });

  it('rejects invalid page values (0, negative, non-numeric) with 400', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { page: 0 }),
      (err) => err.statusCode === 400 && err.message.includes('page must be a positive integer')
    );
    await assert.rejects(
      async () => getQuestions(userA, { page: -3 }),
      (err) => err.statusCode === 400 && err.message.includes('page must be a positive integer')
    );
    await assert.rejects(
      async () => getQuestions(userA, { page: 'invalid' }),
      (err) => err.statusCode === 400 && err.message.includes('page must be a positive integer')
    );
  });

  it('rejects invalid limit values (0, negative, > 100, non-numeric) with 400', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { limit: 0 }),
      (err) => err.statusCode === 400 && err.message.includes('limit must be a positive integer')
    );
    await assert.rejects(
      async () => getQuestions(userA, { limit: 101 }),
      (err) => err.statusCode === 400 && err.message.includes('limit cannot exceed 100')
    );
    await assert.rejects(
      async () => getQuestions(userA, { limit: 'abc' }),
      (err) => err.statusCode === 400 && err.message.includes('limit must be a positive integer')
    );
  });

  it('applies stable sort options (newest, oldest, difficulty)', async () => {
    let capturedSort = null;
    mock.method(Question, 'countDocuments', async () => 1);
    mock.method(Question, 'find', () => ({
      sort: (s) => {
        capturedSort = s;
        return {
          skip: () => ({
            limit: () => ({
              lean: async () => [sampleMCQ],
            }),
          }),
        };
      },
    }));

    // newest -> { createdAt: -1, _id: -1 }
    await getQuestions(userA, { sort: 'newest' });
    assert.deepStrictEqual(capturedSort, { createdAt: -1, _id: -1 });

    // oldest -> { createdAt: 1, _id: 1 }
    await getQuestions(userA, { sort: 'oldest' });
    assert.deepStrictEqual(capturedSort, { createdAt: 1, _id: 1 });

    // difficulty -> { difficulty: 1, createdAt: -1, _id: -1 }
    await getQuestions(userA, { sort: 'difficulty' });
    assert.deepStrictEqual(capturedSort, { difficulty: 1, createdAt: -1, _id: -1 });
  });

  it('rejects invalid sort parameter with 400', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { sort: 'random' }),
      (err) => err.statusCode === 400 && err.message.includes('Invalid sort option')
    );
  });
});

// ─── Suite 4: FIX-07 Batch Retrieval ──────────────────────────────────────────

describe('Batch Retrieval — FIX-07', () => {
  const id1 = new mongoose.Types.ObjectId().toString();
  const id2 = new mongoose.Types.ObjectId().toString();

  beforeEach(() => {
    mock.restoreAll();
  });

  it('retrieves questions by batch IDs using comma-separated string', async () => {
    let capturedFilter = null;
    mock.method(Question, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 2;
    });
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ],
          }),
        }),
      }),
    }));

    const result = await getQuestions(userA, { ids: `${id1},${id2}` });

    assert.strictEqual(capturedFilter.userId, userA);
    assert.deepStrictEqual(capturedFilter._id, { $in: [id1, id2] });
    assert.strictEqual(result.pagination.total, 2);
  });

  it('retrieves questions by batch IDs using an array of IDs', async () => {
    let capturedFilter = null;
    mock.method(Question, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 2;
    });
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ],
          }),
        }),
      }),
    }));

    await getQuestions(userA, { ids: [id1, id2] });
    assert.deepStrictEqual(capturedFilter._id, { $in: [id1, id2] });
  });

  it('rejects invalid ObjectId inside batch request with 400', async () => {
    await assert.rejects(
      async () => getQuestions(userA, { ids: `${id1},invalid-id` }),
      (err) => err.statusCode === 400 && err.message.includes('Invalid ID format in batch request')
    );
  });

  it('rejects batch size exceeding 100 items with 400', async () => {
    const tooManyIds = Array.from({ length: 101 }, () => new mongoose.Types.ObjectId().toString());
    await assert.rejects(
      async () => getQuestions(userA, { ids: tooManyIds }),
      (err) => err.statusCode === 400 && err.message.includes('Batch size cannot exceed 100 IDs')
    );
  });

  it('batchGetQuestionsController handles POST /api/questions/batch', async () => {
    mock.method(Question, 'countDocuments', async () => 1);
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ],
          }),
        }),
      }),
    }));

    const req = {
      userId: userA,
      body: { ids: [id1, id2] },
    };

    let statusCode = null;
    let jsonBody = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (body) => { jsonBody = body; } };
      },
    };

    await batchGetQuestionsController(req, res, () => {});

    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonBody.success, true);
    assert.ok(Array.isArray(jsonBody.questions));
  });

  it('batchGetFlashcardsController handles POST /api/flashcards/batch', async () => {
    mock.method(Flashcard, 'countDocuments', async () => 1);
    mock.method(Flashcard, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleFlashcard],
          }),
        }),
      }),
    }));

    const req = {
      userId: userA,
      body: { ids: [id1, id2] },
    };

    let statusCode = null;
    let jsonBody = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (body) => { jsonBody = body; } };
      },
    };

    await batchGetFlashcardsController(req, res, () => {});

    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonBody.success, true);
    assert.ok(Array.isArray(jsonBody.flashcards));
  });
});

// ─── Suite 5: Single Item & Flashcard Retrieval ───────────────────────────────

describe('getQuestionById & getFlashcardById', () => {
  beforeEach(() => {
    mock.restoreAll();
    mockHierarchy();
  });

  it('successfully retrieves a question belonging to the user', async () => {
    mock.method(Question, 'findOne', async (query) => {
      assert.strictEqual(query.userId, userA);
      return sampleMCQ;
    });

    const question = await getQuestionById(userA, sampleMCQ._id.toString());
    assert.strictEqual(question._id.toString(), sampleMCQ._id.toString());
    assert.strictEqual(question.type, 'MCQ');
  });

  it('returns 404 when question does not exist anywhere', async () => {
    mock.method(Question, 'findOne', async () => null);
    mock.method(Question, 'findById', async () => null);

    const nonExistentId = new mongoose.Types.ObjectId().toString();
    await assert.rejects(
      async () => getQuestionById(userA, nonExistentId),
      (err) => err.statusCode === 404 && err.message.includes('Question not found')
    );
  });

  it('returns 403 when question exists but belongs to a different user (unauthorized)', async () => {
    mock.method(Question, 'findOne', async () => null);
    mock.method(Question, 'findById', async () => ({
      _id: sampleMCQ._id,
      userId: userB,
    }));

    await assert.rejects(
      async () => getQuestionById(userA, sampleMCQ._id.toString()),
      (err) => err.statusCode === 403 && err.message.includes('Unauthorized')
    );
  });

  it('returns 400 for malformed questionId', async () => {
    await assert.rejects(
      async () => getQuestionById(userA, 'invalid-mongo-id'),
      (err) => err.statusCode === 400 && err.message.includes('Invalid questionId format')
    );
  });

  it('retrieves flashcards filtered by user and subject', async () => {
    mock.method(Flashcard, 'countDocuments', async () => 1);
    mock.method(Flashcard, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleFlashcard],
          }),
        }),
      }),
    }));

    const result = await getFlashcards(userA, { subjectId });
    assert.strictEqual(result.flashcards.length, 1);
    assert.strictEqual(result.flashcards[0].front, 'What is Semaphore?');
  });

  it('returns 403 when flashcard belongs to a different user', async () => {
    mock.method(Flashcard, 'findOne', async () => null);
    mock.method(Flashcard, 'findById', async () => ({
      _id: sampleFlashcard._id,
      userId: userB,
    }));

    await assert.rejects(
      async () => getFlashcardById(userA, sampleFlashcard._id.toString()),
      (err) => err.statusCode === 403 && err.message.includes('Unauthorized')
    );
  });
});

// ─── Suite 6: Controllers & Response Format ──────────────────────────────────

describe('Question and Flashcard Controllers — Response Consistency', () => {
  beforeEach(() => {
    mock.restoreAll();
    mockHierarchy();
  });

  it('getQuestionsController returns 200 with questions and pagination metadata', async () => {
    mock.method(Question, 'countDocuments', async () => 1);
    mock.method(Question, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleMCQ],
          }),
        }),
      }),
    }));

    const req = {
      userId: userA,
      query: { subjectId },
    };

    let statusCode = null;
    let jsonBody = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (body) => { jsonBody = body; } };
      },
    };

    await getQuestionsController(req, res, () => {});

    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonBody.success, true);
    assert.ok(Array.isArray(jsonBody.questions));
    assert.strictEqual(jsonBody.questions.length, 1);
    assert.strictEqual(jsonBody.pagination.total, 1);
  });

  it('getQuestionsController returns 401 when userId is missing', async () => {
    const req = { query: {} };
    let statusCode = null;
    let jsonBody = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (body) => { jsonBody = body; } };
      },
    };

    await getQuestionsController(req, res, () => {});
    assert.strictEqual(statusCode, 401);
    assert.strictEqual(jsonBody.success, false);
    assert.ok(jsonBody.message.includes('Authentication required'));
  });

  it('getQuestionByIdController returns 200 with question payload', async () => {
    mock.method(Question, 'findOne', async () => sampleMCQ);

    const req = {
      userId: userA,
      params: { questionId: sampleMCQ._id.toString() },
    };

    let statusCode = null;
    let jsonBody = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (body) => { jsonBody = body; } };
      },
    };

    await getQuestionByIdController(req, res, () => {});
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonBody.success, true);
    assert.strictEqual(jsonBody.question._id.toString(), sampleMCQ._id.toString());
  });

  it('getFlashcardsController returns 200 with flashcards and pagination metadata', async () => {
    mock.method(Flashcard, 'countDocuments', async () => 1);
    mock.method(Flashcard, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [sampleFlashcard],
          }),
        }),
      }),
    }));

    const req = {
      userId: userA,
      query: { subjectId },
    };

    let statusCode = null;
    let jsonBody = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (body) => { jsonBody = body; } };
      },
    };

    await getFlashcardsController(req, res, () => {});
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonBody.success, true);
    assert.ok(Array.isArray(jsonBody.flashcards));
    assert.strictEqual(jsonBody.flashcards.length, 1);
    assert.strictEqual(jsonBody.pagination.total, 1);
  });

  it('getFlashcardByIdController returns 200 with flashcard payload', async () => {
    mock.method(Flashcard, 'findOne', async () => sampleFlashcard);

    const req = {
      userId: userA,
      params: { flashcardId: sampleFlashcard._id.toString() },
    };

    let statusCode = null;
    let jsonBody = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return { json: (body) => { jsonBody = body; } };
      },
    };

    await getFlashcardByIdController(req, res, () => {});
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonBody.success, true);
    assert.strictEqual(jsonBody.flashcard._id.toString(), sampleFlashcard._id.toString());
  });
});
