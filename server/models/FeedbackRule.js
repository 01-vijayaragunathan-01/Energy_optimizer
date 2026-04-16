import mongoose from 'mongoose';

const feedbackRuleSchema = new mongoose.Schema({
  zoneId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Zone',
    required: true,
    index: true,
  },
  rule: {
    type: String,
    required: true,
    trim: true,
  },
  minSetpointC: {
    type: Number,
    required: true,
    min: 16,
    max: 32,
  },
  reason: {
    type: String,
    required: true,
    enum: ['Too Cold for Tenants', 'Cost Too High', 'VIP Meeting', 'Other'],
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

feedbackRuleSchema.index({ zoneId: 1, createdAt: -1 });

export default mongoose.model('FeedbackRule', feedbackRuleSchema);
