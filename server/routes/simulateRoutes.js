import { Router } from 'express';
import { auditAction } from '../middleware/auditMiddleware.js';
import { verifyJWT, verifyRole } from '../middleware/verifyJWT.js';
import { applySimulation, runSimulation } from '../controllers/simulateController.js';

const router = Router();

router.post('/simulate/run', verifyJWT, verifyRole('operator'), auditAction({ action: 'simulate_run', resource: 'simulation' }), runSimulation);
router.post('/simulate/apply', verifyJWT, verifyRole('admin'), auditAction({ action: 'simulate_apply', resource: 'simulation' }), applySimulation);

export default router;
