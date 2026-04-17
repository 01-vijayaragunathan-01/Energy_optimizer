import mongoose from 'mongoose';

const systemConfigSchema = new mongoose.Schema({
  buildingName: { type: String, default: 'HQ Tower 01' },
  aiEngineUrl: { type: String, default: 'http://localhost:8000' },
  liveIngestionInterval: { type: String, default: '*/30 * * * * *' },
  feedbackAutoAdjustInterval: { type: String, default: '*/30 * * * * *' },
  jwtExpiryHours: { type: Number, default: 24 },
}, { timestamps: true });

export default mongoose.model('SystemConfig', systemConfigSchema);
