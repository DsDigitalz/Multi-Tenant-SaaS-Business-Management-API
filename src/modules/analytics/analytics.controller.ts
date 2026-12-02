import { Request, Response, NextFunction } from 'express';
import { AnalyticsService } from './analytics.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class AnalyticsController {
  public static async getOverview(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await AnalyticsService.getOverview();
      return res.status(200).json(ApiResponseBuilder.success(data));
    } catch (err) {
      next(err);
    }
  }
}
