import mongoose from 'mongoose';

const zoneReadingSchema = new mongoose.Schema({
  zone_id:              String,
  zone_name:            String,
  zone_type:            String,
  current_kw:           Number,
  hvac_kw:              Number,
  lighting_kw:          Number,
  occupancy_pct:        Number,
  temperature_setpoint: Number,
  current_temp:         Number,
  outdoor_temp:         Number,
  status:               String,
}, { _id: false });

const energyReadingSchema = new mongoose.Schema({
  building_id:           { type: String, default: 'HQ-TOWER-01' },
  timestamp:             { type: Date, default: Date.now },
  outdoor_temp_c:        Number,
  total_kw:              Number,
  grid_carbon_intensity: Number,
  weather_source:        { type: String, default: 'simulated' },
  source:                { type: String, default: 'simulated' },
  zones:                 [zoneReadingSchema],
}, { timestamps: true });

// Auto-delete after 7 days
energyReadingSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });
energyReadingSchema.index({ building_id: 1, timestamp: -1 });

export default mongoose.model('EnergyReading', energyReadingSchema);
