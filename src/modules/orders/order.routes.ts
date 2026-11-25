import { Router } from 'express';
import { OrderController } from './order.controller';
import { validateRequest } from '../../middlewares/validate.middleware';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';
import {
  createOrderSchema,
  updateOrderStatusSchema,
  createTransactionSchema
} from './order.validator';
import { z } from 'zod';
import { PaymentStatus } from '@prisma/client';

const router = Router();

router.use(authenticateUser);

// ---------------------------------------------------------------------------
// Transactions (nested under orders router or accessible as /orders/transactions)
// ---------------------------------------------------------------------------
router.post(
  '/transactions',
  requirePermissions(Permissions.ORDERS_UPDATE),
  validateRequest({ body: createTransactionSchema }),
  OrderController.createTransaction
);

router.get(
  '/transactions',
  requirePermissions(Permissions.ORDERS_READ),
  OrderController.listTransactions
);

router.get(
  '/transactions/:id',
  requirePermissions(Permissions.ORDERS_READ),
  OrderController.getTransactionById
);

router.patch(
  '/transactions/:id/status',
  requirePermissions(Permissions.ORDERS_UPDATE),
  validateRequest({
    body: z.object({
      status: z.nativeEnum(PaymentStatus),
      externalTxId: z.string().optional()
    })
  }),
  OrderController.updateTransactionStatus
);

// ---------------------------------------------------------------------------
// Orders Core Endpoints
// ---------------------------------------------------------------------------
router.post(
  '/',
  requirePermissions(Permissions.ORDERS_CREATE),
  validateRequest({ body: createOrderSchema }),
  OrderController.create
);

router.get(
  '/',
  requirePermissions(Permissions.ORDERS_READ),
  OrderController.list
);

router.get(
  '/:id',
  requirePermissions(Permissions.ORDERS_READ),
  OrderController.getById
);

router.patch(
  '/:id/status',
  requirePermissions(Permissions.ORDERS_UPDATE),
  validateRequest({ body: updateOrderStatusSchema }),
  OrderController.updateStatus
);

router.post(
  '/:id/cancel',
  requirePermissions(Permissions.ORDERS_CANCEL),
  OrderController.cancel
);

export const orderRouter = router;
