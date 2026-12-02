import { z } from 'zod';
import { CustomerType } from '@prisma/client';

const customerBaseFields = {
  name: z.string().min(1, 'Customer name is required').max(100),
  email: z.string().email('Valid email is required').max(255),
  type: z.nativeEnum(CustomerType),
  phone: z.string().max(25).optional(),
  companyName: z.string().max(100).optional(),
  taxId: z.string().max(50).optional(),
  addressLine1: z.string().optional(),
  addressLine2: z.string().optional(),
  city: z.string().max(50).optional(),
  state: z.string().max(50).optional(),
  postalCode: z.string().max(20).optional(),
  country: z.string().length(2).optional(), // ISO-2 e.g. "US"
  notes: z.string().optional()
};

export const createCustomerSchema = z.object({
  ...customerBaseFields,
  type: z.nativeEnum(CustomerType).default(CustomerType.INDIVIDUAL)
});

// Built from non-defaulted fields so partial PATCH updates never overwrite omitted fields
export const updateCustomerSchema = z.object(customerBaseFields).partial();

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
