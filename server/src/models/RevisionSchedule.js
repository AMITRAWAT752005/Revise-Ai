import mongoose from 'mongoose';

const revisionScheduleSchema = new mongoose.Schema(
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
      index: true,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
    },
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      index: true,
    },
    targetType: {
      type: String,
      enum: ['topic', 'flashcard', 'question', 'subject'],
      default: 'topic',
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    repetitions: {
      type: Number,
      min: 0,
      default: 0,
    },
    intervalDays: {
      type: Number,
      min: 0,
      default: 0,
    },
    easeFactor: {
      type: Number,
      min: 1.3,
      default: 2.5,
    },
    lastScore: {
      type: Number,
      min: 0,
      max: 1,
      default: 0,
    },
    lastDifficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard', 'mixed'],
      default: 'medium',
    },
    lastReviewedAt: {
      type: Date,
    },
    nextRevisionAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true },
);

revisionScheduleSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });
revisionScheduleSchema.index({ userId: 1, nextRevisionAt: 1 });

export const RevisionSchedule = mongoose.model('RevisionSchedule', revisionScheduleSchema);
export default RevisionSchedule;

