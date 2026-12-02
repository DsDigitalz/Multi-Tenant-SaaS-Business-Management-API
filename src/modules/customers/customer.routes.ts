import { Router } from 'express';
import { CustomerController } from './customer.controller';
import { validateRequest, uuidParamSchema } from '../../middlewares/validate.middleware';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';
import { checkQuota } from '../../middlewares/quota.middleware';
import { createCustomerSchema, updateCustomerSchema } from './customer.validator';

const router = Router();

router.use(authenticateUser);

router.post(
  '/',
  requirePermissions(Permissions.CUSTOMERS_CREATE),
  validateRequest({ body: createCustomerSchema }),
  checkQuota('customers'),
  CustomerController.create
);

router.get(
  '/',
  requirePermissions(Permissions.CUSTOMERS_READ),
  CustomerController.list
);

router.get(
  '/:id',
  requirePermissions(Permissions.CUSTOMERS_READ),
  validateRequest({ params: uuidParamSchema }),
  CustomerController.getById
);

router.patch(
  '/:id',
  requirePermissions(Permissions.CUSTOMERS_UPDATE),
  validateRequest({ params: uuidParamSchema, body: updateCustomerSchema }),
  CustomerController.update
);

router.delete(
  '/:id',
  requirePermissions(Permissions.CUSTOMERS_DELETE),
  validateRequest({ params: uuidParamSchema }),
  CustomerController.delete
);

export const customerRouter = router;
