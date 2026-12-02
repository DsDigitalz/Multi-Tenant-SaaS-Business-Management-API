import { z } from 'zod';
import { ItemType } from '@prisma/client';

export const createCategorySchema = z.object({
  name: z.string().min(1, 'Category name is required').max(100),
  slug: z
    .string()
    .min(1, 'Slug is required')
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, and hyphens'),
  description: z.string().optional()
});

const catalogItemBaseFields = {
  name: z.string().min(1, 'Item name is required').max(150),
  sku: z.string().min(1, 'SKU is required').max(50),
  type: z.nativeEnum(ItemType),
  unitPriceCents: z.number().int().min(0, 'Unit price must be non-negative'),
  costPriceCents: z.number().int().min(0).optional(),
  stockQuantity: z.number().int().min(0),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().optional(),
  isActive: z.boolean()
};

export const createCatalogItemSchema = z.object({
  ...catalogItemBaseFields,
  type: z.nativeEnum(ItemType).default(ItemType.PHYSICAL_PRODUCT),
  stockQuantity: z.number().int().min(0).default(0),
  categoryId: z.string().uuid().optional(),
  isActive: z.boolean().default(true)
});

// Built from non-defaulted fields so partial PATCH updates never overwrite omitted fields
export const updateCatalogItemSchema = z.object(catalogItemBaseFields).partial();

export const adjustStockSchema = z.object({
  adjustment: z.number().int().refine((val) => val !== 0, 'Adjustment cannot be zero'),
  reason: z.string().max(255).optional()
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type CreateCatalogItemInput = z.infer<typeof createCatalogItemSchema>;
export type UpdateCatalogItemInput = z.infer<typeof updateCatalogItemSchema>;
export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
