import mongoose from 'mongoose';

const feedbackRuleSchema = new mongoose.Schema({
  scope: {
    type: String,
    enum: ['zone', 'global'],
    default: 'zone',
    index: true,
  },
  zoneId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Zone',
    index: true,
  },
  rule: {
    type: String,
    default: '',
    trim: true,
  },
  minSetpointC: {
    type: Number,
    min: 16,
    max: 32,
  },
  reason: {
    type: String,
    enum: ['Too Cold for Tenants', 'Cost Too High', 'VIP Meeting', 'Other'],
  },
  voteThreshold: {
    type: Number,
    min: 1,
  },
  cooldownMinutes: {
    type: Number,
    min: 1,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
}, {
  versionKey: false,
  collection: 'feedbackrules',
});

feedbackRuleSchema.index({ scope: 1, zoneId: 1, createdAt: -1 });

export default mongoose.model('FeedbackRule', feedbackRuleSchema);
