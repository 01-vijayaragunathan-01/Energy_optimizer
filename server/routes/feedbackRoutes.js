import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { auditAction } from '../middleware/auditMiddleware.js';
import { verifyJWT, verifyRole } from '../middleware/verifyJWT.js';
import {
  getComfortAdjustmentLog,
  getComfortTimeline,
  submitFeedback,
  getFeedbackSummary,
  resetFeedbackRules,
  revertComfortAdjustment,
  saveFeedbackRules,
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

const feedbackLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${req.body?.zoneId || 'unknown'}`,
  message: { error: 'Too many submissions for this zone. Try again in 10 minutes.' },
});

router.post(
  '/feedback',
  feedbackLimiter,
  body('zoneId').isMongoId(),
  body('feedback').isIn(['too_hot', 'just_right', 'too_cold']),
  body('timestamp').optional().isISO8601(),
  validate,
  submitFeedback
);
router.post(
  '/comfort/feedback',
  feedbackLimiter,
  body('zoneId').isMongoId(),
  body('feedback').isIn(['too_hot', 'just_right', 'too_cold']),
  body('timestamp').optional().isISO8601(),
  validate,
  submitFeedback
);

router.get('/feedback/summary', verifyJWT, getFeedbackSummary);
router.get('/comfort/summary', verifyJWT, getFeedbackSummary);
router.get('/comfort/timeline', verifyJWT, getComfortTimeline);

router.post(
  '/feedback/override',
  verifyJWT,
  verifyRole('admin'),
  auditAction({ action: 'feedback_override_rule', resource: 'feedback_rule', getDetail: (req) => req.body?.reason || '' }),
  body('zoneId').isMongoId(),
  body('setpoint').isFloat({ min: 16, max: 32 }),
  body('reason').isIn(['Too Cold for Tenants', 'Cost Too High', 'VIP Meeting', 'Other']),
  validate,
  overrideFeedbackRule
);

router.get('/feedback/rules', getFeedbackRules);
router.get('/comfort/rules', verifyJWT, getFeedbackRules);
router.get('/comfort/adjustments', verifyJWT, getComfortAdjustmentLog);
router.post('/comfort/revert/:adjustmentId', verifyJWT, verifyRole('admin'), auditAction({ action: 'comfort_revert', resource: 'comfort_adjustment' }), revertComfortAdjustment);
router.post('/comfort/rules', verifyJWT, verifyRole('admin'), auditAction({ action: 'comfort_rules_save', resource: 'feedback_rule' }), saveFeedbackRules);
router.delete('/comfort/rules', verifyJWT, verifyRole('admin'), auditAction({ action: 'comfort_rules_reset', resource: 'feedback_rule' }), resetFeedbackRules);

export default router;
