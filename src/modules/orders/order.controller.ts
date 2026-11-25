import { Request, Response, NextFunction } from 'express';
import { OrderService } from './order.service';
import { TransactionService } from './transaction.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class OrderController {
  // --------------------------------------------------------------------------
  // Orders
  // --------------------------------------------------------------------------
  public static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const order = await OrderService.createOrder(req.body);
      return res
        .status(201)
        .json(ApiResponseBuilder.success(order, 'Order created successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { orders, total, page, limit } = await OrderService.listOrders(req.query);
      return res.status(200).json(ApiResponseBuilder.paginated(orders, page, limit, total));
    } catch (err) {
      next(err);
    }
  }

  public static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const order = await OrderService.getOrderById(req.params.id);
      return res.status(200).json(ApiResponseBuilder.success(order));
    } catch (err) {
      next(err);
    }
  }

  public static async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await OrderService.updateOrderStatus(req.params.id, req.body);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(updated, `Order status advanced to ${updated.status}`));
    } catch (err) {
      next(err);
    }
  }

  public static async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const cancelled = await OrderService.cancelOrder(req.params.id);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(cancelled, 'Order cancelled and inventory restored'));
    } catch (err) {
      next(err);
    }
  }

  // --------------------------------------------------------------------------
  // Transactions
  // --------------------------------------------------------------------------
  public static async createTransaction(req: Request, res: Response, next: NextFunction) {
    try {
      const transaction = await TransactionService.createTransaction(req.body);
      return res
        .status(201)
        .json(ApiResponseBuilder.success(transaction, 'Payment transaction recorded successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async listTransactions(req: Request, res: Response, next: NextFunction) {
    try {
      const { transactions, total, page, limit } = await TransactionService.listTransactions(req.query);
      return res.status(200).json(ApiResponseBuilder.paginated(transactions, page, limit, total));
    } catch (err) {
      next(err);
    }
  }

  public static async getTransactionById(req: Request, res: Response, next: NextFunction) {
    try {
      const transaction = await TransactionService.getTransactionById(req.params.id);
      return res.status(200).json(ApiResponseBuilder.success(transaction));
    } catch (err) {
      next(err);
    }
  }

  public static async updateTransactionStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { status, externalTxId } = req.body;
      const updated = await TransactionService.updateTransactionStatus(req.params.id, status, externalTxId);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(updated, 'Transaction status updated successfully'));
    } catch (err) {
      next(err);
    }
  }
}
