import mongoose from 'mongoose';

const kpiSnapshotSchema = new mongoose.Schema({
  building_id:       { type: String, default: 'HQ-TOWER-01' },
  timestamp:         { type: Date, default: Date.now },
  total_kwh_24h:     Number,
  cost_24h_inr:      Number,
  co2_24h_kg:        Number,
  baseline_kwh_24h:  Number,
  savings_pct:       Number,
  mape:              Number,
  efficiency_score:  Number,
  carbon_trees_equiv:Number,
  top_consumer:      String,
}, { timestamps: true });

// Keep last 30 days
kpiSnapshotSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
kpiSnapshotSchema.index({ building_id: 1, timestamp: -1 });

export default mongoose.model('KPISnapshot', kpiSnapshotSchema);
