import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  XP_REWARDS,
  computeLevelFromXp,
  computeUpdatedStreak,
} from '../src/services/userProgressService.js';

describe('Phase 4K gamification integration', () => {
  it('defines expected XP rewards for questions, flashcards, and sessions', () => {
    assert.equal(XP_REWARDS.question, 10);
    assert.equal(XP_REWARDS.flashcard, 5);
    assert.equal(XP_REWARDS.session, 50);
  });

  it('computes levels from cumulative XP', () => {
    assert.equal(computeLevelFromXp(0), 1);
    assert.equal(computeLevelFromXp(99), 1);
    assert.equal(computeLevelFromXp(100), 2);
    assert.equal(computeLevelFromXp(250), 3);
  });

  it('maintains, increments, and resets streaks based on activity dates', () => {
    const day1 = new Date('2026-12-10T10:00:00.000Z');
    const sameDayLater = new Date('2026-12-10T20:00:00.000Z');
    const day2 = new Date('2026-12-11T09:00:00.000Z');
    const day4 = new Date('2026-12-13T09:00:00.000Z');

    const first = computeUpdatedStreak({ currentStreak: 0, longestStreak: 0, lastActivityAt: null, now: day1 });
    assert.equal(first.streak, 1);
    assert.equal(first.longestStreak, 1);

    const sameDay = computeUpdatedStreak({ currentStreak: 1, longestStreak: 1, lastActivityAt: day1, now: sameDayLater });
    assert.equal(sameDay.streak, 1);

    const nextDay = computeUpdatedStreak({ currentStreak: 1, longestStreak: 1, lastActivityAt: day1, now: day2 });
    assert.equal(nextDay.streak, 2);
    assert.equal(nextDay.longestStreak, 2);

    const missed = computeUpdatedStreak({ currentStreak: 4, longestStreak: 4, lastActivityAt: day2, now: day4 });
    assert.equal(missed.streak, 1);
    assert.equal(missed.longestStreak, 4);
  });
});

