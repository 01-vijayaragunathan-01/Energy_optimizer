import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { getAnomalies, getAnomalyHistory, acknowledgeAnomaly, checkAnomalies } from '../controllers/anomalyController.js';

const router = Router();

router.get('/anomalies',                     verifyJWT, getAnomalies);
router.post('/anomalies/check',              verifyJWT, checkAnomalies);
router.get('/anomalies/history',             verifyJWT, getAnomalyHistory);
router.patch('/anomalies/:id/acknowledge',   verifyJWT, acknowledgeAnomaly);

export default router;
