import { z } from 'zod';
import { OrderStatus, PaymentMethod } from '@prisma/client';

export const orderLineItemSchema = z.object({
  itemId: z.string().uuid('Item ID must be a valid UUID').optional(),
  itemName: z.string().min(1, 'Item name is required').max(150),
  unitPriceCents: z.number().int().min(0, 'Unit price must be non-negative'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1')
});

export const createOrderSchema = z.object({
  customerId: z.string().uuid('Customer ID must be a valid UUID'),
  items: z.array(orderLineItemSchema).min(1, 'At least one line item is required'),
  taxCents: z.number().int().min(0).default(0),
  discountCents: z.number().int().min(0).default(0),
  notes: z.string().max(1000).optional(),
  dueDate: z.string().datetime().optional()
});

export const updateOrderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus)
});

export const createTransactionSchema = z.object({
  orderId: z.string().uuid('Order ID must be a valid UUID'),
  method: z.nativeEnum(PaymentMethod).default(PaymentMethod.MANUAL_ENTRY),
  amountCents: z.number().int().positive('Amount must be positive'),
  currency: z.string().length(3).default('USD'),
  externalTxId: z.string().max(100).optional(),
  paidAt: z.string().datetime().optional()
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
