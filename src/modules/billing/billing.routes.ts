import { Router } from 'express';
import { BillingController } from './billing.controller';
import { validateRequest } from '../../middlewares/validate.middleware';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';
import {
  upgradePlanSchema,
  customerPortalSchema,
  stripeWebhookSchema
} from './billing.validator';

const router = Router();

// Public: webhook receiver
router.post('/webhook', validateRequest({ body: stripeWebhookSchema }), BillingController.webhook);

// Public or Authenticated: list plans
router.get('/plans', BillingController.listPlans);

// Authenticated & Protected routes
router.use(authenticateUser);

router.get(
  '/subscription',
  requirePermissions(Permissions.BILLING_READ),
  BillingController.getSubscription
);

router.post(
  '/upgrade',
  requirePermissions(Permissions.BILLING_MANAGE),
  validateRequest({ body: upgradePlanSchema }),
  BillingController.upgrade
);

router.post(
  '/portal',
  requirePermissions(Permissions.BILLING_MANAGE),
  validateRequest({ body: customerPortalSchema }),
  BillingController.portal
);

export const billingRouter = router;
