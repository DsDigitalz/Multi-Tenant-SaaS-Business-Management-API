import { Request, Response, NextFunction } from 'express';
import { BillingService } from './billing.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class BillingController {
  public static async listPlans(req: Request, res: Response, next: NextFunction) {
    try {
      const plans = await BillingService.listPlans();
      return res.status(200).json(ApiResponseBuilder.success(plans));
    } catch (err) {
      next(err);
    }
  }

  public static async getSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await BillingService.getCurrentSubscription();
      return res.status(200).json(ApiResponseBuilder.success(data));
    } catch (err) {
      next(err);
    }
  }

  public static async upgrade(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await BillingService.upgradePlan(req.body);
      return res
        .status(200)
        .json(ApiResponseBuilder.success(result, 'Subscription plan updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async portal(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await BillingService.createCustomerPortalSession(req.body);
      return res.status(200).json(ApiResponseBuilder.success(result));
    } catch (err) {
      next(err);
    }
  }

  public static async webhook(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await BillingService.handleWebhook(req.body);
      return res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
}
