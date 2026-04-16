import mongoose from 'mongoose';

const adaptationLogSchema = new mongoose.Schema({
  building_id: { type: String, default: 'HQ-TOWER-01', index: true },
  timestamp:   { type: Date, default: Date.now, index: true },

  type:        { type: String, required: true },
  zone_id:     { type: String },
  zone_name:   { type: String },
  message:     { type: String },
  payload:     { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

// Auto-delete after 7 days
adaptationLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });
adaptationLogSchema.index({ building_id: 1, timestamp: -1 });

export default mongoose.model('AdaptationLog', adaptationLogSchema);
