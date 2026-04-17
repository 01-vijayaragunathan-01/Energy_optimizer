import { Router } from 'express';
import { auditAction } from '../middleware/auditMiddleware.js';
import { verifyJWT, verifyRole } from '../middleware/verifyJWT.js';
import { applyLightingPlan, optimize, getScheduleHistory, generateSchedule, getLatestSchedule, getLightingPlan } from '../controllers/scheduleController.js';

const router = Router();

router.post('/optimize',          verifyJWT, verifyRole('operator'), auditAction({ action: 'schedule_optimize', resource: 'schedule' }), optimize);
router.post('/schedule/generate', verifyJWT, verifyRole('operator'), auditAction({ action: 'schedule_generate', resource: 'schedule' }), generateSchedule);
router.get('/schedule/latest',    verifyJWT, getLatestSchedule);
router.get('/schedules',          verifyJWT, getScheduleHistory);
router.get('/lighting/plan',      verifyJWT, getLightingPlan);
router.patch('/schedule/zones/:id/lighting', verifyJWT, verifyRole('admin'), auditAction({ action: 'lighting_apply', resource: 'schedule_zone' }), applyLightingPlan);

export default router;
