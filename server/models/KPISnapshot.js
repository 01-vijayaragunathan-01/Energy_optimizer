import mongoose from 'mongoose';

const kpiSnapshotSchema = new mongoose.Schema({
  building_id:       { type: String, default: 'HQ-TOWER-01' },
  timestamp:         { type: Date, default: Date.now },
  current_power_draw_kw: Number,
  today_energy_used_kwh: Number,
  total_kwh_24h:     Number,
  cost_24h_inr:      Number,
  co2_24h_kg:        Number,
  baseline_kwh_24h:  Number,
  savings_kwh:       Number,
  savings_pct:       Number,
  predicted_savings_today_kwh: Number,
  predicted_savings_today_cost_inr: Number,
  forecast_accuracy_mape: Number,
  mae_kwh:           Number,
  rmse_kwh:          Number,
  mape:              Number,
  efficiency_score:  Number,
  peak_demand_kw:    Number,
  carbon_trees_equiv:Number,
  top_consumer:      String,
  zone_count:        Number,
  zone_breakdown:    mongoose.Schema.Types.Mixed,
}, { timestamps: true });

// Keep last 30 days
kpiSnapshotSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
kpiSnapshotSchema.index({ building_id: 1, timestamp: -1 });

export default mongoose.model('KPISnapshot', kpiSnapshotSchema);
