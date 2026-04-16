import { Router } from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { getKPIs, getKPIHistory } from '../controllers/kpiController.js';

const router = Router();

router.get('/kpis',          verifyJWT, getKPIs);
router.get('/kpis/history',  verifyJWT, getKPIHistory);

export default router;
