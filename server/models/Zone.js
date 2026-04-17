import mongoose from 'mongoose';

const overrideSchema = new mongoose.Schema({
  hvacMode: { type: String, enum: ['Cooling', 'Heating', 'Standby', 'Off'], default: 'Cooling' },
  setpoint: Number,
  lightingLevel: Number,
  durationType: { type: String, enum: ['next_event', 'hours', 'permanent'], default: 'hours' },
  durationHours: Number,
  expiresAt: Date,
  createdBy: String,
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const zoneSchema = new mongoose.Schema({
  zone_id:        { type: String, required: true, unique: true },
  name:           { type: String, required: true },
  area_sqft:      { type: Number, required: true },
  floor:          { type: Number, default: 0 },
  max_occupancy:  { type: Number, default: 0 },
  zone_type:      { type: String, enum: ['office','seminar','server','executive','cafeteria','reception','restroom','parking'], required: true },
  sensors:        [String],
  activeOverride: overrideSchema,
}, { timestamps: true });

export default mongoose.model('Zone', zoneSchema);
