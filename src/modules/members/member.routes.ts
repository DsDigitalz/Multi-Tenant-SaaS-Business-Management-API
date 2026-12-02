import { Router, Request, Response, NextFunction } from 'express';
import { MemberRole } from '@prisma/client';
import { MemberController } from './member.controller';
import { validateRequest, uuidParamSchema } from '../../middlewares/validate.middleware';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';
import { checkQuota } from '../../middlewares/quota.middleware';
import { ForbiddenError } from '../../errors/app.error';
import { inviteMemberSchema, acceptInviteSchema, updateMemberSchema } from './member.validator';

function preventOwnerEscalation(req: Request, res: Response, next: NextFunction) {
  if (req.body?.roleType === MemberRole.OWNER && req.user?.role !== MemberRole.OWNER) {
    return next(new ForbiddenError('Only the organization Owner can assign or invite the Owner role'));
  }
  next();
}

const router = Router();

// Public invitation acceptance
router.post('/accept-invite', validateRequest({ body: acceptInviteSchema }), MemberController.acceptInvite);

// Authenticated & RBAC Gated member management
router.use(authenticateUser);

router.get('/', requirePermissions(Permissions.MEMBERS_READ), MemberController.list);
router.post(
  '/invite',
  requirePermissions(Permissions.MEMBERS_INVITE),
  validateRequest({ body: inviteMemberSchema }),
  preventOwnerEscalation,
  checkQuota('employees'),
  MemberController.invite
);
router.patch(
  '/:id',
  requirePermissions(Permissions.MEMBERS_UPDATE),
  validateRequest({ params: uuidParamSchema, body: updateMemberSchema }),
  preventOwnerEscalation,
  MemberController.update
);
router.delete(
  '/:id',
  requirePermissions(Permissions.MEMBERS_REMOVE),
  validateRequest({ params: uuidParamSchema }),
  MemberController.remove
);

export const memberRouter = router;
