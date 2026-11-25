import { Request, Response, NextFunction } from 'express';
import { AuthService } from './auth.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class AuthController {
  public static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const userAgent = req.headers['user-agent'];

      const result = await AuthService.register(req.body, ipAddress, userAgent);

      return res
        .status(201)
        .json(ApiResponseBuilder.success(result, 'Organization and account created successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const userAgent = req.headers['user-agent'];

      const result = await AuthService.login(req.body, ipAddress, userAgent);

      return res.status(200).json(ApiResponseBuilder.success(result, 'Login successful'));
    } catch (err) {
      next(err);
    }
  }

  public static async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const userAgent = req.headers['user-agent'];

      const result = await AuthService.refreshToken(req.body.refreshToken, ipAddress, userAgent);

      return res
        .status(200)
        .json(ApiResponseBuilder.success(result, 'Token refreshed successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      await AuthService.logout(req.body.refreshToken);
      return res.status(200).json(ApiResponseBuilder.success(null, 'Logged out successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async me(req: Request, res: Response, next: NextFunction) {
    try {
      return res.status(200).json(
        ApiResponseBuilder.success(
          {
            user: req.user,
            tenantId: req.tenantId
          },
          'Current user context retrieved successfully'
        )
      );
    } catch (err) {
      next(err);
    }
  }
}
