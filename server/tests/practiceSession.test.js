import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { evaluateObjectiveAnswer } from '../src/services/practiceSessionService.js';
import PracticeSession from '../src/models/PracticeSession.js';

describe('Phase 4F practice session', () => {
  it('grades scalar objective answers case-insensitively', () => {
    assert.equal(
      evaluateObjectiveAnswer({ type: 'MCQ', correctAnswer: 'Processor' }, ' processor '),
      true,
    );
    assert.equal(
      evaluateObjectiveAnswer({ type: 'TrueFalse', correctAnswer: 'true' }, 'false'),
      false,
    );
    assert.equal(
      evaluateObjectiveAnswer({ type: 'TrueFalse', correctAnswer: 'true' }, true),
      true,
    );
  });

  it('grades sequence answers in the required order', () => {
    const question = {
      type: 'Sequence',
      orderedItems: ['Plan', 'Build', 'Test'],
    };
    assert.equal(evaluateObjectiveAnswer(question, ['Plan', 'Build', 'Test']), true);
    assert.equal(evaluateObjectiveAnswer(question, ['Build', 'Plan', 'Test']), false);
  });

  it('requires session ownership and at least one question at schema level', () => {
    const session = new PracticeSession({
      userId: new mongoose.Types.ObjectId(),
      subjectId: new mongoose.Types.ObjectId(),
      questionIds: [],
    });
    const error = session.validateSync();
    assert.ok(error?.errors.questionIds);
    assert.ok(error?.errors.userId === undefined);
  });
});
