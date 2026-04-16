import mongoose from 'mongoose';

const zoneSchema = new mongoose.Schema({
  zone_id:        { type: String, required: true, unique: true },
  name:           { type: String, required: true },
  area_sqft:      { type: Number, required: true },
  floor:          { type: Number, default: 0 },
  max_occupancy:  { type: Number, default: 0 },
  zone_type:      { type: String, enum: ['office','seminar','server','executive','cafeteria','reception','restroom','parking'], required: true },
  sensors:        [String],
}, { timestamps: true });

export default mongoose.model('Zone', zoneSchema);
