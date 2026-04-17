import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { exportEnergyReadings, getEnergyHistory, getEnergyHistorySeries, ingestEnergy } from '../controllers/energyController.js';

const router = Router();

router.post('/energy/ingest', verifyJWT, ingestEnergy);
router.get('/energy/history', verifyJWT, getEnergyHistorySeries);
router.get('/energy/:zoneId/history', verifyJWT, getEnergyHistory);
router.get('/energy/export', verifyJWT, exportEnergyReadings);

export default router;
