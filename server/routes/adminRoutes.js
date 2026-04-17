import { Router } from 'express';
import { auditAction } from '../middleware/auditMiddleware.js';
import { verifyJWT, verifyRole } from '../middleware/verifyJWT.js';
import { getAuditLogs, getSystemConfig, updateSystemConfig } from '../controllers/adminController.js';

const router = Router();

router.get('/admin/config', verifyJWT, verifyRole('admin'), getSystemConfig);
router.patch('/admin/config', verifyJWT, verifyRole('admin'), auditAction({ action: 'admin_config_update', resource: 'system_config' }), updateSystemConfig);
router.get('/admin/audit-log', verifyJWT, verifyRole('admin'), getAuditLogs);

export default router;
