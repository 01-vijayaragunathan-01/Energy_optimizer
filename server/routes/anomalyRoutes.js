import { Router } from 'express';
import { auditAction } from '../middleware/auditMiddleware.js';
import { verifyJWT, verifyRole } from '../middleware/verifyJWT.js';
import {
  acknowledgeAnomaly,
  checkAnomalies,
  clearResolvedAnomalies,
  getAnomalies,
  getAnomalyById,
  getAnomalyHistory,
  getAnomalyStats,
  getResolvedAnomalies,
  investigateAnomaly,
  recheckAnomaly,
  resolveAnomaly,
} from '../controllers/anomalyController.js';

const router = Router();

router.get('/anomalies', verifyJWT, getAnomalies);
router.get('/anomalies/stats', verifyJWT, getAnomalyStats);
router.post('/anomalies/check', verifyJWT, verifyRole('operator'), auditAction({ action: 'anomaly_check', resource: 'anomaly' }), checkAnomalies);
router.get('/anomalies/history', verifyJWT, getAnomalyHistory);
router.get('/anomalies/resolved', verifyJWT, getResolvedAnomalies);
router.delete('/anomalies/resolved', verifyJWT, verifyRole('admin'), auditAction({ action: 'anomaly_clear_resolved', resource: 'anomaly' }), clearResolvedAnomalies);
router.get('/anomalies/:id', verifyJWT, getAnomalyById);
router.patch('/anomalies/:id/acknowledge', verifyJWT, verifyRole('operator'), auditAction({ action: 'anomaly_acknowledge', resource: 'anomaly' }), acknowledgeAnomaly);
router.post('/anomalies/:id/investigate', verifyJWT, verifyRole('operator'), auditAction({ action: 'anomaly_investigate', resource: 'anomaly', getDetail: (req) => req.body?.note || '' }), investigateAnomaly);
router.patch('/anomalies/:id/resolve', verifyJWT, verifyRole('admin'), auditAction({ action: 'anomaly_resolve', resource: 'anomaly', getDetail: (req) => req.body?.resolutionNote || '' }), resolveAnomaly);
router.post('/anomalies/:id/recheck', verifyJWT, verifyRole('operator'), auditAction({ action: 'anomaly_recheck', resource: 'anomaly' }), recheckAnomaly);

export default router;
