import { Router } from 'express';
import { AnalyticsController } from './analytics.controller';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';

const router = Router();

router.use(authenticateUser);

router.get(
  '/overview',
  requirePermissions(Permissions.ORDERS_READ),
  AnalyticsController.getOverview
);

export const analyticsRouter = router;
