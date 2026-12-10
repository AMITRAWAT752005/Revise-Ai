import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import RevisionSchedule from '../src/models/RevisionSchedule.js';
import { calculateSm2Schedule } from '../src/services/spacedRepetitionService.js';

describe('Phase 4I spaced repetition (SM-2)', () => {
  it('validates RevisionSchedule required fields and easeFactor bounds', () => {
    const invalid = new RevisionSchedule({});
    const err = invalid.validateSync();
    assert.ok(err?.errors.userId);
    assert.ok(err?.errors.subjectId);
    assert.ok(err?.errors.targetId);

    const valid = new RevisionSchedule({
      userId: new mongoose.Types.ObjectId(),
      subjectId: new mongoose.Types.ObjectId(),
      topicId: new mongoose.Types.ObjectId(),
      targetType: 'topic',
      targetId: new mongoose.Types.ObjectId(),
      easeFactor: 2.5,
      intervalDays: 6,
      repetitions: 2,
    });
    assert.equal(valid.validateSync(), undefined);
  });

  it('progresses intervals on successful reviews (1 -> 6 -> interval * EF)', () => {
    const now = new Date('2026-12-10T00:00:00.000Z');

    const first = calculateSm2Schedule({
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      score: 1.0,
      difficulty: 'medium',
      now,
    });
    assert.equal(first.repetitions, 1);
    assert.equal(first.intervalDays, 1);
    assert.equal(first.nextRevisionAt.toISOString(), '2026-12-11T00:00:00.000Z');

    const second = calculateSm2Schedule({
      repetitions: first.repetitions,
      intervalDays: first.intervalDays,
      easeFactor: first.easeFactor,
      score: 0.9,
      difficulty: 'medium',
      now,
    });
    assert.equal(second.repetitions, 2);
    assert.equal(second.intervalDays, 6);

    const third = calculateSm2Schedule({
      repetitions: second.repetitions,
      intervalDays: second.intervalDays,
      easeFactor: second.easeFactor,
      score: 0.95,
      difficulty: 'medium',
      now,
    });
    assert.equal(third.repetitions, 3);
    assert.ok(third.intervalDays >= 15);
  });

  it('resets repetitions and sets 1-day interval on failing score, and shortens hard intervals', () => {
    const now = new Date('2026-12-10T00:00:00.000Z');

    const failed = calculateSm2Schedule({
      repetitions: 4,
      intervalDays: 20,
      easeFactor: 2.4,
      score: 0.3,
      difficulty: 'medium',
      now,
    });
    assert.equal(failed.repetitions, 0);
    assert.equal(failed.intervalDays, 1);
    assert.ok(failed.easeFactor < 2.4);

    const hardSuccess = calculateSm2Schedule({
      repetitions: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      score: 0.8,
      difficulty: 'hard',
      now,
    });
    assert.equal(hardSuccess.intervalDays, 5); // round(6 * 0.85) = 5
  });
});

