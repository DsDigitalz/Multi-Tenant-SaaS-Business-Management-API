import { Router } from 'express';
import { AuditController } from './audit.controller';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';

const router = Router();

router.use(authenticateUser);

router.get('/', requirePermissions(Permissions.AUDIT_READ), AuditController.list);

export const auditRouter = router;
