import { Request, Response, NextFunction } from 'express';
import { CustomerService } from './customer.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class CustomerController {
  public static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const customer = await CustomerService.createCustomer(req.body);
      return res
        .status(201)
        .json(ApiResponseBuilder.success(customer, 'Customer created successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { customers, total, page, limit } = await CustomerService.listCustomers(req.query);
      return res.status(200).json(ApiResponseBuilder.paginated(customers, page, limit, total));
    } catch (err) {
      next(err);
    }
  }

  public static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const customer = await CustomerService.getCustomerById(req.params.id);
      return res.status(200).json(ApiResponseBuilder.success(customer));
    } catch (err) {
      next(err);
    }
  }

  public static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const customer = await CustomerService.updateCustomer(req.params.id, req.body);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(customer, 'Customer updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await CustomerService.deleteCustomer(req.params.id);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(result, 'Customer deleted successfully'));
    } catch (err) {
      next(err);
    }
  }
}
