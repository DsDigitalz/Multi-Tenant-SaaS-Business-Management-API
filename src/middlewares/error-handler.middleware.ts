import { Request, Response, NextFunction } from 'express';
import { AppError } from '../errors/app.error';
import { env } from '../config/env.config';

export function errorHandlerMiddleware(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Known operational errors
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.errorCode,
        message: err.message,
        details: err.details || null,
        timestamp: new Date().toISOString(),
        path: req.originalUrl
      }
    });
  }

  // Handle Unexpected / System errors
  console.error('Unhandled Server Error:', err);

  const isProduction = env.NODE_ENV === 'production';

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: isProduction ? 'An unexpected internal error occurred' : err.message,
      ...(isProduction ? {} : { stack: err.stack }),
      timestamp: new Date().toISOString(),
      path: req.originalUrl
    }
  });
}
