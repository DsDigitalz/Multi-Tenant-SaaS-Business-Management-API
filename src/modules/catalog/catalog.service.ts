import { ItemType } from '@prisma/client';
import { prisma } from '../../database/prisma.service';
import { getTenantContext } from '../../database/tenant-context';
import { ConflictError, NotFoundError, BadRequestError } from '../../errors/app.error';
import {
  CreateCategoryInput,
  CreateCatalogItemInput,
  UpdateCatalogItemInput,
  AdjustStockInput
} from './catalog.validator';
import { parsePagination } from '../../utils/pagination';

const ALLOWED_CATALOG_SORT_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'name',
  'sku',
  'unitPriceCents',
  'stockQuantity',
  'type'
]);

export class CatalogService {
  // --------------------------------------------------------------------------
  // Categories
  // --------------------------------------------------------------------------
  public static async createCategory(input: CreateCategoryInput) {
    const { tenantId } = getTenantContext();

    const existing = await prisma.category.findFirst({
      where: { tenantId, slug: input.slug.toLowerCase() }
    });

    if (existing) {
      throw new ConflictError(`Category with slug '${input.slug}' already exists`);
    }

    const category = await prisma.category.create({
      data: {
        ...input,
        slug: input.slug.toLowerCase(),
        tenantId
      }
    });

    return category;
  }

  public static async listCategories() {
    const { tenantId } = getTenantContext();

    const categories = await prisma.category.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { items: true }
        }
      }
    });

    return categories;
  }

  // --------------------------------------------------------------------------
  // Catalog Items
  // --------------------------------------------------------------------------
  public static async createItem(input: CreateCatalogItemInput) {
    const { tenantId } = getTenantContext();

    const existingSku = await prisma.catalogItem.findFirst({
      where: { tenantId, sku: input.sku.toUpperCase() }
    });

    if (existingSku) {
      throw new ConflictError(`Item with SKU '${input.sku}' already exists in your catalog`);
    }

    if (input.categoryId) {
      const category = await prisma.category.findFirst({
        where: { id: input.categoryId, tenantId }
      });
      if (!category) {
        throw new NotFoundError('Category not found in your organization');
      }
    }

    const item = await prisma.catalogItem.create({
      data: {
        ...input,
        sku: input.sku.toUpperCase(),
        tenantId
      },
      include: {
        category: {
          select: { id: true, name: true, slug: true }
        }
      }
    });

    return item;
  }

  public static async listItems(query: any) {
    const { tenantId } = getTenantContext();
    const { page, limit, skip } = parsePagination(query);

    const search = typeof query.search === 'string' ? query.search.trim() : undefined;
    const categoryId = typeof query.categoryId === 'string' ? query.categoryId : undefined;
    let type: ItemType | undefined;
    if (query.type !== undefined) {
      if (!Object.values(ItemType).includes(query.type as ItemType)) {
        throw new BadRequestError(`Invalid item type filter '${query.type}'`);
      }
      type = query.type as ItemType;
    }
    const isActive = query.isActive !== undefined ? query.isActive === 'true' : undefined;

    const where: any = {
      tenantId,
      ...(categoryId ? { categoryId } : {}),
      ...(type ? { type } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } }
            ]
          }
        : {})
    };

    const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy : 'createdAt';
    const sortBy = ALLOWED_CATALOG_SORT_FIELDS.has(requestedSortBy) ? requestedSortBy : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      prisma.catalogItem.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          category: {
            select: { id: true, name: true }
          }
        }
      }),
      prisma.catalogItem.count({ where })
    ]);

    return { items, total, page, limit };
  }

  public static async getItemById(itemId: string) {
    const { tenantId } = getTenantContext();

    const item = await prisma.catalogItem.findFirst({
      where: { id: itemId, tenantId },
      include: {
        category: true
      }
    });

    if (!item) {
      throw new NotFoundError(`Catalog item with ID '${itemId}' not found`);
    }

    return item;
  }

  public static async updateItem(itemId: string, input: UpdateCatalogItemInput) {
    const { tenantId } = getTenantContext();

    const item = await prisma.catalogItem.findFirst({
      where: { id: itemId, tenantId }
    });

    if (!item) {
      throw new NotFoundError(`Catalog item with ID '${itemId}' not found`);
    }

    if (input.sku && input.sku.toUpperCase() !== item.sku) {
      const skuConflict = await prisma.catalogItem.findFirst({
        where: {
          tenantId,
          sku: input.sku.toUpperCase(),
          id: { not: itemId }
        }
      });
      if (skuConflict) {
        throw new ConflictError(`Item with SKU '${input.sku}' already exists in your catalog`);
      }
    }

    if (input.categoryId) {
      const category = await prisma.category.findFirst({
        where: { id: input.categoryId, tenantId }
      });
      if (!category) {
        throw new NotFoundError('Category not found in your organization');
      }
    }

    const updated = await prisma.catalogItem.update({
      where: { id: itemId },
      data: {
        ...input,
        ...(input.sku ? { sku: input.sku.toUpperCase() } : {})
      },
      include: {
        category: true
      }
    });

    return updated;
  }

  /**
   * Atomic stock adjustment: safely prevents negative inventory via conditional update.
   */
  public static async adjustStock(itemId: string, input: AdjustStockInput) {
    const { tenantId } = getTenantContext();

    const item = await prisma.catalogItem.findFirst({
      where: { id: itemId, tenantId }
    });

    if (!item) {
      throw new NotFoundError(`Catalog item with ID '${itemId}' not found`);
    }

    if (item.type !== 'PHYSICAL_PRODUCT') {
      throw new BadRequestError('Stock levels can only be adjusted for physical products');
    }

    if (input.adjustment < 0) {
      const requiredStock = Math.abs(input.adjustment);
      const updatedCount = await prisma.catalogItem.updateMany({
        where: {
          id: itemId,
          tenantId,
          stockQuantity: { gte: requiredStock }
        },
        data: {
          stockQuantity: { increment: input.adjustment }
        }
      });

      if (updatedCount.count === 0) {
        throw new BadRequestError(
          `Insufficient stock. Available: ${item.stockQuantity}, attempted deduction: ${requiredStock}`
        );
      }
    } else {
      await prisma.catalogItem.update({
        where: { id: itemId },
        data: {
          stockQuantity: { increment: input.adjustment }
        }
      });
    }

    const refreshed = await prisma.catalogItem.findFirstOrThrow({
      where: { id: itemId, tenantId }
    });

    return {
      itemId: refreshed.id,
      name: refreshed.name,
      sku: refreshed.sku,
      previousStock: item.stockQuantity,
      currentStock: refreshed.stockQuantity,
      adjustment: input.adjustment,
      reason: input.reason || 'Manual inventory adjustment'
    };
  }

  public static async deleteItem(itemId: string) {
    const { tenantId } = getTenantContext();

    const item = await prisma.catalogItem.findFirst({
      where: { id: itemId, tenantId }
    });

    if (!item) {
      throw new NotFoundError(`Catalog item with ID '${itemId}' not found`);
    }

    await prisma.catalogItem.delete({
      where: { id: itemId }
    });

    return { deleted: true };
  }
}
