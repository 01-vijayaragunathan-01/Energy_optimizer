import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { getCurrentSession, login, logout, register } from '../controllers/authController.js';
import { verifyJWT } from '../middleware/verifyJWT.js';

const router = Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Validation failed', details: errors.array() });
  }
  next();
};

router.post(
  '/register',
  body('username').isString().trim().isLength({ min: 3, max: 32 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }),
  body('role').optional().isIn(['admin', 'operator', 'viewer']),
  body('adminCreate').optional().isBoolean(),
  validate,
  register
);

router.post(
  '/login',
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }),
  validate,
  login
);

router.post('/logout', logout);
router.get('/me', verifyJWT, getCurrentSession);

export default router;
