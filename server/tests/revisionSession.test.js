import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildUnifiedRevisionItems } from '../src/services/revisionSessionService.js';

describe('Phase 4J unified revision session', () => {
  it('combines flashcards and questions into a single interleaved workflow without leaking answers', () => {
    const qId = new mongoose.Types.ObjectId();
    const fId = new mongoose.Types.ObjectId();

    const items = buildUnifiedRevisionItems(
      [
        {
          _id: qId,
          type: 'MCQ',
          questionText: 'Which protocol is connectionless?',
          options: ['TCP', 'UDP', 'HTTP', 'FTP'],
          correctAnswer: 'UDP',
          idealAnswer: 'UDP',
          sourceChunks: [new mongoose.Types.ObjectId()],
        },
      ],
      [
        {
          _id: fId,
          front: 'What does UDP stand for?',
          back: 'User Datagram Protocol',
          sourceChunks: [new mongoose.Types.ObjectId()],
        },
      ],
    );

    assert.equal(items.length, 2);
    assert.equal(items[0].itemType, 'flashcard');
    assert.equal(items[0].front, 'What does UDP stand for?');
    assert.equal(items[0].sourceChunks, undefined);

    assert.equal(items[1].itemType, 'question');
    assert.equal(items[1].questionText, 'Which protocol is connectionless?');
    assert.equal(items[1].correctAnswer, undefined);
    assert.equal(items[1].idealAnswer, undefined);
  });
});

