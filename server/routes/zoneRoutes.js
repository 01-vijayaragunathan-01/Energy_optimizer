import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { getZones, createZone } from '../controllers/zoneController.js';

const router = Router();

router.get('/zones', getZones);
router.post('/zones', verifyJWT, createZone);

export default router;
