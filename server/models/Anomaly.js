import mongoose from 'mongoose';

const investigationNoteSchema = new mongoose.Schema({
  note: { type: String, required: true },
  by: { type: String, default: 'system' },
  at: { type: Date, default: Date.now },
}, { _id: false });

const anomalySchema = new mongoose.Schema({
  zone_id:           { type: String, required: true },
  zone_name:         String,
  timestamp:         { type: Date, default: Date.now },
  value_kw:          Number,
  expected_kw:       Number,
  threshold_kw:      Number,
  z_score:           Number,
  isolation_score:   Number,
  deviation_pct:     Number,
  severity:          { type: String, enum: ['info', 'warning', 'critical'], default: 'warning' },
  detection_method:  { type: String, default: 'z_score' },
  anomaly_type:      { type: String, default: 'threshold breach' },
  confidence_pct:    { type: Number, default: 75 },
  message:           String,
  status:            { type: String, enum: ['active', 'acknowledged', 'investigating', 'resolved'], default: 'active' },
  resolved:          { type: Boolean, default: false },
  resolvedAt:        Date,
  resolvedBy:        String,
  resolutionNote:    String,
  acknowledged:      { type: Boolean, default: false },
  acknowledgedAt:    Date,
  acknowledgedBy:    String,
  investigationNotes:[investigationNoteSchema],
}, { timestamps: true });

anomalySchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
anomalySchema.index({ zone_id: 1, timestamp: -1 });
anomalySchema.index({ severity: 1, status: 1 });

export default mongoose.model('Anomaly', anomalySchema);
