import { Router } from 'express';
import { CatalogController } from './catalog.controller';
import { validateRequest, uuidParamSchema } from '../../middlewares/validate.middleware';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { requirePermissions } from '../../middlewares/rbac.middleware';
import { Permissions } from '../../constants/permissions';
import { checkQuota } from '../../middlewares/quota.middleware';
import {
  createCategorySchema,
  createCatalogItemSchema,
  updateCatalogItemSchema,
  adjustStockSchema
} from './catalog.validator';

const router = Router();

router.use(authenticateUser);

// Categories
router.post(
  '/categories',
  requirePermissions(Permissions.CATALOG_CREATE),
  validateRequest({ body: createCategorySchema }),
  CatalogController.createCategory
);

router.get(
  '/categories',
  requirePermissions(Permissions.CATALOG_READ),
  CatalogController.listCategories
);

// Items
router.post(
  '/items',
  requirePermissions(Permissions.CATALOG_CREATE),
  validateRequest({ body: createCatalogItemSchema }),
  checkQuota('products'),
  CatalogController.createItem
);

router.get(
  '/items',
  requirePermissions(Permissions.CATALOG_READ),
  CatalogController.listItems
);

router.get(
  '/items/:id',
  requirePermissions(Permissions.CATALOG_READ),
  validateRequest({ params: uuidParamSchema }),
  CatalogController.getItemById
);

router.patch(
  '/items/:id',
  requirePermissions(Permissions.CATALOG_UPDATE),
  validateRequest({ params: uuidParamSchema, body: updateCatalogItemSchema }),
  CatalogController.updateItem
);

router.post(
  '/items/:id/stock',
  requirePermissions(Permissions.CATALOG_UPDATE),
  validateRequest({ params: uuidParamSchema, body: adjustStockSchema }),
  CatalogController.adjustStock
);

router.delete(
  '/items/:id',
  requirePermissions(Permissions.CATALOG_DELETE),
  validateRequest({ params: uuidParamSchema }),
  CatalogController.deleteItem
);

export const catalogRouter = router;
