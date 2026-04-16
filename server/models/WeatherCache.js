import mongoose from 'mongoose';

const forecastEntrySchema = new mongoose.Schema({
  hour:       Number,
  temp:       Number,
  humidity:   Number,
  condition:  String,
}, { _id: false });

const weatherCacheSchema = new mongoose.Schema({
  city:       { type: String, required: true },
  fetched_at: { type: Date, default: Date.now },
  temp_c:     Number,
  feels_like: Number,
  humidity:   Number,
  description:String,
  source:     { type: String, default: 'openweathermap' },
  forecast:   [forecastEntrySchema],
}, { timestamps: true });

// Auto-expire after 1 hour
weatherCacheSchema.index({ createdAt: 1 }, { expireAfterSeconds: 3600 });
weatherCacheSchema.index({ city: 1, fetched_at: -1 });

export default mongoose.model('WeatherCache', weatherCacheSchema);
