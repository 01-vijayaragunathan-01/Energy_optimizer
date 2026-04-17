import mongoose from 'mongoose';

const zoneScheduleSchema = new mongoose.Schema({
  zone_id:         String,
  zone_name:       String,
  zone_type:       String,
  hvac_setpoint_c: Number,
  lighting_pct:    Number,
  occupancy_pct:   Number,
  optimized_kw:    Number,
  baseline_kw:     Number,
  outdoor_temp_c:  Number,
  solar_w_m2:      Number,
}, { _id: false });

const hourSchema = new mongoose.Schema({
  hour:       Number,
  time_label: String,
  zones:      [zoneScheduleSchema],
}, { _id: false });

const summarySchema = new mongoose.Schema({
  total_optimized_kwh: Number,
  total_baseline_kwh:  Number,
  kwh_saved:           Number,
  cost_saved_inr:      Number,
  co2_saved_kg:        Number,
  pct_saved:           Number,
  mape_pct:            Number,
  efficiency_score:    Number,
}, { _id: false });

const scheduleSchema = new mongoose.Schema({
  building_id:    { type: String, default: 'HQ-TOWER-01' },
  generated_at:   { type: Date, default: Date.now },
  schedule:       [hourSchema],
  summary:        summarySchema,
  baseline:       mongoose.Schema.Types.Mixed,
  simulated:      mongoose.Schema.Types.Mixed,
  ai_insights:    [mongoose.Schema.Types.Mixed],
  key_decisions:  [mongoose.Schema.Types.Mixed],
  explanation:    mongoose.Schema.Types.Mixed,
  parameters:     mongoose.Schema.Types.Mixed,
  latency_ms:     Number,
  weather_source: { type: String, default: 'simulated' },
  source:         { type: String, default: 'optimize' },
  
  // Top-level fields for easy querying
  savings_kwh:    Number,
  savings_pct:    Number,
  baseline_kwh:   Number,
}, { timestamps: true });

scheduleSchema.index({ generated_at: -1 });
scheduleSchema.index({ building_id: 1, generated_at: -1 });

export default mongoose.model('Schedule', scheduleSchema);
