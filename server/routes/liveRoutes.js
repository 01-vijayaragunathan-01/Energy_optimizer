import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { getLive, getHistory, getDbHistory, getOccupancyPattern, getAdaptations } from '../controllers/liveController.js';

const router = Router();

router.get('/live',               verifyJWT, getLive);
router.get('/history',            verifyJWT, getHistory);
router.get('/history/db',         verifyJWT, getDbHistory);
router.get('/occupancy/pattern',  verifyJWT, getOccupancyPattern);
router.get('/live/occupancy-pattern', verifyJWT, getOccupancyPattern);
router.get('/adaptations',        verifyJWT, getAdaptations);

export default router;
