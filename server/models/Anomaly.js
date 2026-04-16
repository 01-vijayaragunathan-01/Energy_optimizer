import mongoose from 'mongoose';

const anomalySchema = new mongoose.Schema({
  zone_id:           { type: String, required: true },
  zone_name:         String,
  timestamp:         { type: Date, default: Date.now },
  value_kw:          Number,
  expected_kw:       Number,
  z_score:           Number,
  isolation_score:   Number,
  deviation_pct:     Number,
  severity:          { type: String, enum: ['warning', 'critical'], default: 'warning' },
  detection_method:  { type: String, default: 'z_score' },
  message:           String,
  resolved:          { type: Boolean, default: false },
  resolved_at:       Date,
  acknowledged:      { type: Boolean, default: false },
  acknowledged_at:   Date,
}, { timestamps: true });

anomalySchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
anomalySchema.index({ zone_id: 1, timestamp: -1 });
anomalySchema.index({ severity: 1, acknowledged: 1 });

export default mongoose.model('Anomaly', anomalySchema);
