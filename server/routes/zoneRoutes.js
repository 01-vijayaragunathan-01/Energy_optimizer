import { Router } from 'express';
import { auditAction } from '../middleware/auditMiddleware.js';
import { verifyJWT, verifyRole } from '../middleware/verifyJWT.js';
import { createZone, getZones, overrideZone } from '../controllers/zoneController.js';

const router = Router();

router.get('/zones', getZones);
router.post('/zones', verifyJWT, verifyRole('admin'), auditAction({ action: 'zone_create', resource: 'zone' }), createZone);
router.patch('/zones/:id/override', verifyJWT, verifyRole('admin'), auditAction({ action: 'zone_override', resource: 'zone' }), overrideZone);

export default router;
