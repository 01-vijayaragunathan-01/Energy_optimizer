import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
  user: { type: String, required: true },
  action: { type: String, required: true },
  resource: { type: String, required: true },
  resourceId: { type: String, default: '' },
  detail: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now },
}, { versionKey: false });

auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ resource: 1, timestamp: -1 });

export default mongoose.model('AuditLog', auditLogSchema);
