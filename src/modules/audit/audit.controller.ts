import { Request, Response, NextFunction } from 'express';
import { AuditService } from './audit.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class AuditController {
  public static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { logs, total, page, limit } = await AuditService.listAuditLogs(req.query);
      return res.status(200).json(ApiResponseBuilder.paginated(logs, page, limit, total));
    } catch (err) {
      next(err);
    }
  }
}
