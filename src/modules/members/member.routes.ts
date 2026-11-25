import { Router } from 'express';
import { MemberController } from './member.controller';
import { validateRequest } from '../../middlewares/validate.middleware';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';
import { checkQuota } from '../../middlewares/quota.middleware';
import { inviteMemberSchema, acceptInviteSchema, updateMemberSchema } from './member.validator';

const router = Router();

// Public invitation acceptance
router.post('/accept-invite', validateRequest({ body: acceptInviteSchema }), MemberController.acceptInvite);

// Authenticated & RBAC Gated member management
router.use(authenticateUser);

router.get('/', requirePermissions(Permissions.MEMBERS_READ), MemberController.list);
router.post('/invite', requirePermissions(Permissions.MEMBERS_INVITE), validateRequest({ body: inviteMemberSchema }), checkQuota('employees'), MemberController.invite);
router.patch('/:id', requirePermissions(Permissions.MEMBERS_UPDATE), validateRequest({ body: updateMemberSchema }), MemberController.update);
router.delete('/:id', requirePermissions(Permissions.MEMBERS_REMOVE), MemberController.remove);

export const memberRouter = router;
