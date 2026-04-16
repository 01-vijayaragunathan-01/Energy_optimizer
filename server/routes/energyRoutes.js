import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { ingestEnergy, getEnergyHistory } from '../controllers/energyController.js';

const router = Router();

router.post('/energy/ingest', verifyJWT, ingestEnergy);
router.get('/energy/:zoneId/history', verifyJWT, getEnergyHistory);

export default router;
