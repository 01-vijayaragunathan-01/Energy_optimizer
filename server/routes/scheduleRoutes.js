import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { optimize, getScheduleHistory, generateSchedule, getLatestSchedule, getLightingPlan } from '../controllers/scheduleController.js';

const router = Router();

router.post('/optimize',          verifyJWT, optimize);
router.post('/schedule/generate', verifyJWT, generateSchedule);
router.get('/schedule/latest',    verifyJWT, getLatestSchedule);
router.get('/schedules',          verifyJWT, getScheduleHistory);
router.get('/lighting/plan',      verifyJWT, getLightingPlan);

export default router;
