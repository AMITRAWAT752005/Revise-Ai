import UserProgress from '../models/UserProgress.js';
import Subject from '../models/Subject.js';

export const ensureUserProgress = async (userId, session = null) => {
  if (!userId) {
    throw new Error('User ID is required to initialize progress.');
  }

  const options = { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true };
  if (session) {
    options.session = session;
  }

  return UserProgress.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId } },
    options,
  );
};

export const syncSubjectCount = async (userId, session = null) => {
  if (!userId) {
    throw new Error('User ID is required to synchronize progress.');
  }

  const query = Subject.countDocuments({ userId });
  if (session) {
    query.session(session);
  }
  const subjectCount = await query;

  await ensureUserProgress(userId, session);

  const options = { returnDocument: 'after' };
  if (session) {
    options.session = session;
  }

  return UserProgress.findOneAndUpdate(
    { userId },
    { $set: { subjectCount } },
    options,
  );
};

export const incrementSubjectCount = async (userId, session = null) => {
  if (!userId) {
    throw new Error('User ID is required to increment subject count.');
  }

  await ensureUserProgress(userId, session);

  const options = { returnDocument: 'after' };
  if (session) {
    options.session = session;
  }

  return UserProgress.findOneAndUpdate(
    { userId },
    { $inc: { subjectCount: 1 } },
    options,
  );
};

export const decrementSubjectCount = async (userId, session = null) => {
  if (!userId) {
    throw new Error('User ID is required to decrement subject count.');
  }

  await ensureUserProgress(userId, session);

  const options = { returnDocument: 'after' };
  if (session) {
    options.session = session;
  }

  return UserProgress.findOneAndUpdate(
    { userId },
    { $inc: { subjectCount: -1 } },
    options,
  );
};

export const updateActivityProgress = async (userId, updates = {}, session = null) => {
  if (!userId) {
    throw new Error('User ID is required to update progress.');
  }

  const allowedFields = [
    'xp',
    'level',
    'streak',
    'longestStreak',
    'totalQuestionsAnswered',
    'totalQuestionsCorrect',
    'totalStudyTime',
    'dailyRevisionGoal',
    'dailyRevisionCompleted',
    'lastActivityAt',
    'lastRevisionAt',
  ];

  const progressUpdates = Object.fromEntries(
    Object.entries(updates).filter(([field, value]) => allowedFields.includes(field) && value !== undefined),
  );

  await ensureUserProgress(userId, session);

  const options = { returnDocument: 'after', runValidators: true };
  if (session) {
    options.session = session;
  }

  return UserProgress.findOneAndUpdate(
    { userId },
    { $set: progressUpdates },
    options,
  );
};

export const XP_REWARDS = {
  question: 10,
  flashcard: 5,
  session: 50,
};

export const computeLevelFromXp = (xp) => (
  Math.max(1, Math.floor(Math.max(0, Number(xp) || 0) / 100) + 1)
);

const startOfUtcDayMs = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};

export const computeUpdatedStreak = ({
  currentStreak = 0,
  longestStreak = 0,
  lastActivityAt = null,
  now = new Date(),
}) => {
  const todayMs = startOfUtcDayMs(now);
  let nextStreak = Math.max(0, Number(currentStreak) || 0);

  if (!lastActivityAt) {
    nextStreak = 1;
  } else {
    const lastMs = startOfUtcDayMs(lastActivityAt);
    const diffDays = Math.round((todayMs - lastMs) / (24 * 60 * 60 * 1000));
    if (diffDays === 0) {
      nextStreak = Math.max(1, nextStreak);
    } else if (diffDays === 1) {
      nextStreak += 1;
    } else if (diffDays > 1) {
      nextStreak = 1;
    }
  }

  return {
    streak: nextStreak,
    longestStreak: Math.max(Number(longestStreak) || 0, nextStreak),
  };
};

export const recordLearningActivity = async (userId, activity = {}) => {
  const progress = await ensureUserProgress(userId);
  const type = activity.type || 'question';
  const count = Math.max(0, Number(activity.count ?? 1));
  const unitXp = XP_REWARDS[type] ?? 0;
  const xpEarned = unitXp * count;
  const now = activity.now ? new Date(activity.now) : new Date();

  const nextXp = (progress.xp || 0) + xpEarned;
  const nextLevel = computeLevelFromXp(nextXp);
  const { streak, longestStreak } = computeUpdatedStreak({
    currentStreak: progress.streak,
    longestStreak: progress.longestStreak,
    lastActivityAt: progress.lastActivityAt,
    now,
  });

  const isSameDay = progress.lastActivityAt
    && startOfUtcDayMs(progress.lastActivityAt) === startOfUtcDayMs(now);
  const dailyIncrement = type === 'session' ? 0 : count;
  const nextDailyCompleted = (isSameDay ? (progress.dailyRevisionCompleted || 0) : 0) + dailyIncrement;

  progress.xp = nextXp;
  progress.level = nextLevel;
  progress.streak = streak;
  progress.longestStreak = longestStreak;
  progress.totalStudyTime = (progress.totalStudyTime || 0) + Math.max(0, Number(activity.timeTakenSeconds) || 0);
  progress.dailyRevisionCompleted = nextDailyCompleted;
  progress.lastActivityAt = now;

  if (type === 'question') {
    progress.totalQuestionsAnswered = (progress.totalQuestionsAnswered || 0) + count;
    if (activity.isCorrect) {
      progress.totalQuestionsCorrect = (progress.totalQuestionsCorrect || 0) + count;
    }
  }
  if (type === 'session' || type === 'flashcard') {
    progress.lastRevisionAt = now;
  }

  await progress.save();
  return {
    xpEarned,
    xp: progress.xp,
    level: progress.level,
    streak: progress.streak,
    longestStreak: progress.longestStreak,
    dailyRevisionCompleted: progress.dailyRevisionCompleted,
  };
};

