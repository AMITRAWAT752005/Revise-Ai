import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  evaluateSubjectiveAnswer,
  isSubjectiveQuestionType,
} from '../src/services/answerEvaluationService.js';

describe('Phase 4G subjective answer evaluation', () => {
  it('identifies subjective question types accurately', () => {
    assert.equal(isSubjectiveQuestionType('ShortAnswer'), true);
    assert.equal(isSubjectiveQuestionType('SHORT'), true);
    assert.equal(isSubjectiveQuestionType('LONG'), true);
    assert.equal(isSubjectiveQuestionType('MCQ'), false);
    assert.equal(isSubjectiveQuestionType('OneWord'), false);
  });

  it('evaluates subjective answers against user-scoped RAG chunks via LLM', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const subjectId = new mongoose.Types.ObjectId().toString();
    let capturedRagParams = null;
    let capturedPromptText = '';

    const result = await evaluateSubjectiveAnswer(
      {
        userId,
        question: {
          type: 'ShortAnswer',
          subjectId,
          questionText: 'Explain why UDP is faster than TCP.',
          correctAnswer: 'UDP is connectionless and skips three-way handshake and retransmission.',
          explanation: 'UDP avoids connection setup overhead.',
        },
        answer: 'UDP does not do a handshake before sending packets.',
      },
      {
        buildRagContext: async (params) => {
          capturedRagParams = params;
          return {
            contextText: 'UDP is a connectionless protocol that avoids the three-way handshake and delivery guarantees.',
            sources: [{ chunkId: 'chunk-101', citation: 'Page 4' }],
          };
        },
        callLlm: async ({ promptText }) => {
          capturedPromptText = promptText;
          return {
            score: 7,
            maxScore: 10,
            headline: 'Good Understanding',
            feedback: 'You correctly noted that UDP skips the handshake.',
            missingPoints: ['Mention that UDP is connectionless and skips retransmission.'],
            criteria: [{ title: 'Handshake', description: 'Identified lack of connection setup.' }],
            quickTip: 'Always mention connectionless delivery.',
          };
        },
      },
    );

    assert.equal(capturedRagParams.userId, userId);
    assert.equal(capturedRagParams.subjectId, subjectId);
    assert.ok(capturedPromptText.includes('chunk-101'));
    assert.equal(result.score, 7);
    assert.equal(result.normalizedScore, 0.7);
    assert.equal(result.isCorrect, true);
    assert.equal(result.usedFallback, false);
    assert.deepEqual(result.missingPoints, ['Mention that UDP is connectionless and skips retransmission.']);
    assert.deepEqual(result.sourceChunkIds, ['chunk-101']);
  });

  it('falls back to question.sourceChunks and heuristic scoring when RAG/LLM fail', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const chunkId = new mongoose.Types.ObjectId();

    const result = await evaluateSubjectiveAnswer(
      {
        userId,
        question: {
          type: 'LONG',
          questionText: 'What is normalization in databases?',
          correctAnswer: 'Normalization organizes tables to reduce redundancy and dependency.',
          sourceChunks: [chunkId],
        },
        answer: 'Normalization organizes database tables to reduce redundancy.',
      },
      {
        buildRagContext: async () => {
          throw new Error('Qdrant unavailable');
        },
        findChunks: async () => [
          { _id: chunkId, text: 'Database normalization reduces data redundancy across tables.', pageStart: 2 },
        ],
        callLlm: async () => {
          throw new Error('LLM rate limited');
        },
      },
    );

    assert.equal(result.usedFallback, true);
    assert.ok(result.score >= 0 && result.score <= 10);
    assert.equal(typeof result.feedback, 'string');
    assert.ok(Array.isArray(result.missingPoints));
    assert.deepEqual(result.sourceChunkIds, [chunkId.toString()]);
  });

  it('returns score 0 for empty subjective answers without calling LLM', async () => {
    let llmCalled = false;
    const result = await evaluateSubjectiveAnswer(
      {
        userId: new mongoose.Types.ObjectId().toString(),
        question: {
          type: 'ShortAnswer',
          questionText: 'Define polymorphism.',
          correctAnswer: 'Ability of objects to take multiple forms.',
        },
        answer: '   ',
      },
      {
        buildRagContext: async () => ({ contextText: '', sources: [] }),
        callLlm: async () => {
          llmCalled = true;
          return {};
        },
      },
    );

    assert.equal(llmCalled, false);
    assert.equal(result.score, 0);
    assert.equal(result.isCorrect, false);
    assert.equal(result.usedFallback, true);
  });
});

