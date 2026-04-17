import AuditLog from '../models/AuditLog.js';
import { getDBStatus } from '../db.js';

export const auditAction = ({ action, resource, getDetail, getResourceId } = {}) => (req, res, next) => {
  res.on('finish', () => {
    if (!getDBStatus()) return;
    if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return;
    if (res.statusCode >= 400) return;

    const detail = typeof getDetail === 'function' ? getDetail(req, res) : getDetail || '';
    const resourceId = typeof getResourceId === 'function'
      ? getResourceId(req, res)
      : (res.locals.auditResourceId || req.params.id || '');

    AuditLog.create({
      user: req.user?.username || req.user?.email || 'system',
      action: action || `${req.method.toLowerCase()}_${resource || 'resource'}`,
      resource: resource || 'resource',
      resourceId: String(resourceId || ''),
      detail: String(detail || ''),
      timestamp: new Date(),
    }).catch((error) => {
      console.warn('[AUDIT] Failed to write audit log:', error?.message || error);
    });
  });

  next();
};
