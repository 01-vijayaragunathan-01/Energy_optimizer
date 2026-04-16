import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema({
  zoneId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Zone',
    required: true,
    index: true,
  },
  feedback: {
    type: String,
    enum: ['too_hot', 'just_right', 'too_cold'],
    required: true,
    index: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,
  },
}, { versionKey: false });

feedbackSchema.index({ zoneId: 1, timestamp: -1 });

export default mongoose.model('Feedback', feedbackSchema);
