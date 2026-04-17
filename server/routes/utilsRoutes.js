import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { getDbStats, validateAccuracy } from '../controllers/utilsController.js';

const router = Router();

router.get('/db/stats',          verifyJWT, getDbStats);
router.post('/accuracy/validate',verifyJWT, validateAccuracy);
router.post('/utils/validate',   verifyJWT, validateAccuracy);

export default router;
