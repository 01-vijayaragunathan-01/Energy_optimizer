import { Router } from 'express';
import { auditAction } from '../middleware/auditMiddleware.js';
import { verifyJWT, verifyRole } from '../middleware/verifyJWT.js';
import { deactivateUser, listUsers, updateUserRole } from '../controllers/userController.js';

const router = Router();

router.get('/users', verifyJWT, verifyRole('admin'), listUsers);
router.patch('/users/:id/role', verifyJWT, verifyRole('admin'), auditAction({ action: 'user_role_change', resource: 'user', getDetail: (req) => req.body?.role || '' }), updateUserRole);
router.patch('/users/:id/deactivate', verifyJWT, verifyRole('admin'), auditAction({ action: 'user_deactivate', resource: 'user' }), deactivateUser);

export default router;
