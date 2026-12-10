import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    answer: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    isCorrect: {
      type: Boolean,
      required: true,
    },
    score: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    timeTakenSeconds: {
      type: Number,
      min: 0,
      default: 0,
    },
    evaluation: {
      score: Number,
      maxScore: Number,
      headline: String,
      feedback: String,
      missingPoints: [String],
      criteria: [
        {
          _id: false,
          title: String,
          description: String,
        },
      ],
      quickTip: String,
      sourceChunkIds: [String],
      usedFallback: Boolean,
    },
    answeredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const practiceSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
    },
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
    },
    filters: {
      difficulty: {
        type: String,
        enum: ['easy', 'medium', 'hard', 'mixed'],
        default: 'mixed',
      },
      types: {
        type: [String],
        default: [],
      },
    },
    questionIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Question',
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: 'A practice session requires at least one question.',
      },
    },
    answers: {
      type: [answerSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'abandoned'],
      default: 'active',
      index: true,
    },
    currentIndex: {
      type: Number,
      min: 0,
      default: 0,
    },
    score: {
      type: Number,
      min: 0,
      default: 0,
    },
    completedAt: Date,
  },
  { timestamps: true },
);

practiceSessionSchema.index({ userId: 1, status: 1, createdAt: -1 });
practiceSessionSchema.index({ userId: 1, subjectId: 1, topicId: 1 });

const PracticeSession = mongoose.model('PracticeSession', practiceSessionSchema);

export { PracticeSession };
export default PracticeSession;
