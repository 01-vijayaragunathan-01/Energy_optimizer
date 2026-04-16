import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { verifyJWT } from '../middleware/verifyJWT.js';
import {
  submitFeedback,
  getFeedbackSummary,
  overrideFeedbackRule,
  getFeedbackRules,
} from '../controllers/feedbackController.js';

const router = Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Validation failed', details: errors.array() });
  }
  return next();
};

router.post(
  '/feedback',
  body('zoneId').isMongoId(),
  body('feedback').isIn(['too_hot', 'just_right', 'too_cold']),
  body('timestamp').optional().isISO8601(),
  validate,
  submitFeedback
);

router.get('/feedback/summary', verifyJWT, getFeedbackSummary);

router.post(
  '/feedback/override',
  verifyJWT,
  body('zoneId').isMongoId(),
  body('setpoint').isFloat({ min: 16, max: 32 }),
  body('reason').isIn(['Too Cold for Tenants', 'Cost Too High', 'VIP Meeting', 'Other']),
  validate,
  overrideFeedbackRule
);

router.get('/feedback/rules', getFeedbackRules);

export default router;
