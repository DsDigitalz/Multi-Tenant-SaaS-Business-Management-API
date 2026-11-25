import { Request, Response, NextFunction } from 'express';
import { CatalogService } from './catalog.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class CatalogController {
  public static async createCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const category = await CatalogService.createCategory(req.body);
      return res
        .status(201)
        .json(ApiResponseBuilder.success(category, 'Category created successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async listCategories(req: Request, res: Response, next: NextFunction) {
    try {
      const categories = await CatalogService.listCategories();
      return res.status(200).json(ApiResponseBuilder.success(categories));
    } catch (err) {
      next(err);
    }
  }

  public static async createItem(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await CatalogService.createItem(req.body);
      return res
        .status(201)
        .json(ApiResponseBuilder.success(item, 'Catalog item created successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async listItems(req: Request, res: Response, next: NextFunction) {
    try {
      const { items, total, page, limit } = await CatalogService.listItems(req.query);
      return res.status(200).json(ApiResponseBuilder.paginated(items, page, limit, total));
    } catch (err) {
      next(err);
    }
  }

  public static async getItemById(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await CatalogService.getItemById(req.params.id);
      return res.status(200).json(ApiResponseBuilder.success(item));
    } catch (err) {
      next(err);
    }
  }

  public static async updateItem(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await CatalogService.updateItem(req.params.id, req.body);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(item, 'Catalog item updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async adjustStock(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await CatalogService.adjustStock(req.params.id, req.body);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(result, 'Stock adjusted successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async deleteItem(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await CatalogService.deleteItem(req.params.id);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(result, 'Catalog item deleted successfully'));
    } catch (err) {
      next(err);
    }
  }
}
