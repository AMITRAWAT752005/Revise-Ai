import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import QuestionAttempt from '../src/models/QuestionAttempt.js';
import { computePerformanceSummary } from '../src/services/performanceService.js';

describe('Phase 4H performance tracking', () => {
  it('validates required fields and score bounds on QuestionAttempt schema', () => {
    const invalid = new QuestionAttempt({});
    const err = invalid.validateSync();
    assert.ok(err?.errors.userId);
    assert.ok(err?.errors.subjectId);
    assert.ok(err?.errors.questionId);
    assert.ok(err?.errors.questionType);
    assert.ok(err?.errors.isCorrect);
    assert.ok(err?.errors.score);

    const valid = new QuestionAttempt({
      userId: new mongoose.Types.ObjectId(),
      subjectId: new mongoose.Types.ObjectId(),
      questionId: new mongoose.Types.ObjectId(),
      questionType: 'MCQ',
      userAnswer: 'UDP',
      isCorrect: true,
      score: 1,
      timeTakenSeconds: 12,
    });
    assert.equal(valid.validateSync(), undefined);
  });

  it('aggregates overall accuracy, subject/topic breakdowns, and weak topics', () => {
    const subId = new mongoose.Types.ObjectId().toString();
    const weakTopicId = new mongoose.Types.ObjectId().toString();
    const strongTopicId = new mongoose.Types.ObjectId().toString();

    const summary = computePerformanceSummary(
      [
        { subjectId: subId, topicId: weakTopicId, questionType: 'MCQ', isCorrect: false, score: 0, timeTakenSeconds: 20 },
        { subjectId: subId, topicId: weakTopicId, questionType: 'MCQ', isCorrect: false, score: 0, timeTakenSeconds: 10 },
        { subjectId: subId, topicId: weakTopicId, questionType: 'ShortAnswer', isCorrect: true, score: 0.7, timeTakenSeconds: 30 },
        { subjectId: subId, topicId: strongTopicId, questionType: 'TrueFalse', isCorrect: true, score: 1, timeTakenSeconds: 8 },
        { subjectId: subId, topicId: strongTopicId, questionType: 'TrueFalse', isCorrect: true, score: 1, timeTakenSeconds: 12 },
      ],
      {
        subjectNames: { [subId]: 'Computer Networks' },
        topicNames: { [weakTopicId]: 'TCP Congestion', [strongTopicId]: 'OSI Layers' },
        weakThreshold: 70,
      },
    );

    assert.equal(summary.overall.totalAttempts, 5);
    assert.equal(summary.overall.correctAttempts, 3);
    assert.equal(summary.overall.accuracyPercent, 60);
    assert.equal(summary.overall.averageTimeSeconds, 16);

    assert.equal(summary.bySubject.length, 1);
    assert.equal(summary.bySubject[0].subjectName, 'Computer Networks');
    assert.equal(summary.bySubject[0].accuracyPercent, 60);

    assert.equal(summary.weakTopics.length, 1);
    assert.equal(summary.weakTopics[0].topicName, 'TCP Congestion');
    assert.equal(summary.weakTopics[0].accuracyPercent, 33);
    assert.equal(summary.weakTopics[0].isWeak, true);
  });
});

