import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.config';
import { tenantContextMiddleware } from './middlewares/tenant.middleware';
import { errorHandlerMiddleware } from './middlewares/error-handler.middleware';
import { authenticateUser } from './middlewares/auth.middleware';
import { requirePermissions } from './middlewares/rbac.middleware';
import { ApiResponseBuilder } from './utils/api-response';
import { authRouter } from './modules/auth/auth.routes';
import { memberRouter } from './modules/members/member.routes';
import { customerRouter } from './modules/customers/customer.routes';
import { catalogRouter } from './modules/catalog/catalog.routes';
import { orderRouter } from './modules/orders/order.routes';
import { billingRouter } from './modules/billing/billing.routes';
import { auditRouter } from './modules/audit/audit.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { auditTrailMiddleware } from './middlewares/audit.middleware';
import swaggerUi from 'swagger-ui-express';
import { swaggerDocument } from './config/swagger.config';

export function createApp(): Application {
  const app = express();

  // 1. Security & Core Middlewares
  app.use(helmet());
  app.use(
    cors({
      origin: '*', // Adjust or specify whitelist per tenant domain in production
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID', 'X-Request-ID']
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  // Rate limiting (skipped in automated test environment)
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    message: {
      success: false,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Rate limit exceeded. Please try again later.'
      }
    }
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    message: {
      success: false,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many authentication attempts. Please wait 15 minutes.'
      }
    }
  });

  app.use(`${env.API_PREFIX}/auth/login`, authLimiter);
  app.use(`${env.API_PREFIX}/auth/register`, authLimiter);
  app.use(env.API_PREFIX, apiLimiter);

  // 2. Public Root, Health Check & Swagger Documentation (No tenant context needed)
  const buildApiInfo = () => ({
    name: 'Nexus Multi-Tenant SaaS Business Management Platform API',
    version: '1.0.0',
    environment: env.NODE_ENV,
    links: {
      health: '/health',
      docs: '/docs',
      openApiSpec: '/docs.json',
      apiBase: env.API_PREFIX
    },
    endpoints: {
      auth: `${env.API_PREFIX}/auth`,
      members: `${env.API_PREFIX}/members`,
      customers: `${env.API_PREFIX}/customers`,
      catalog: `${env.API_PREFIX}/catalog`,
      orders: `${env.API_PREFIX}/orders`,
      billing: `${env.API_PREFIX}/billing`,
      audit: `${env.API_PREFIX}/audit`,
      analytics: `${env.API_PREFIX}/analytics`
    }
  });

  app.get('/', (req: Request, res: Response) => {
    return res
      .status(200)
      .json(ApiResponseBuilder.success(buildApiInfo(), 'Welcome to Nexus Multi-Tenant SaaS API'));
  });

  app.get('/health', (req: Request, res: Response) => {
    return res.status(200).json(
      ApiResponseBuilder.success(
        {
          status: 'healthy',
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
          environment: env.NODE_ENV
        },
        'Nexus Multi-Tenant API is healthy and operational'
      )
    );
  });

  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
  app.get('/docs.json', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerDocument);
  });

  // 3. Mount Tenant Context Resolver for all API routes
  app.use(env.API_PREFIX, tenantContextMiddleware());
  app.use(env.API_PREFIX, auditTrailMiddleware());

  // 4. API Routes Mounting
  app.use(`${env.API_PREFIX}/auth`, authRouter);
  app.use(`${env.API_PREFIX}/members`, memberRouter);
  app.use(`${env.API_PREFIX}/customers`, customerRouter);
  app.use(`${env.API_PREFIX}/catalog`, catalogRouter);
  app.use(`${env.API_PREFIX}/orders`, orderRouter);
  app.use(`${env.API_PREFIX}/billing`, billingRouter);
  app.use(`${env.API_PREFIX}/audit`, auditRouter);
  app.use(`${env.API_PREFIX}/analytics`, analyticsRouter);

  const apiRouter = express.Router();

  apiRouter.get('/', (req: Request, res: Response) => {
    return res
      .status(200)
      .json(ApiResponseBuilder.success(buildApiInfo(), 'Nexus API v1 is operational'));
  });

  apiRouter.get('/tenant/current', (req: Request, res: Response) => {
    return res.status(200).json(
      ApiResponseBuilder.success(
        {
          tenantId: (req as any).tenantId,
          requestId: (req as any).requestId
        },
        'Current tenant context resolved successfully'
      )
    );
  });

  // RBAC-protected endpoint used in Phase 2 tests
  apiRouter.get(
    '/protected/billing-report',
    authenticateUser,
    requirePermissions('billing:read'),
    (req: Request, res: Response) => {
      return res.status(200).json(
        ApiResponseBuilder.success(
          { reportId: 'rpt_123', status: 'CONFIDENTIAL_BILLING_DATA' },
          'Billing report accessed successfully'
        )
      );
    }
  );

  app.use(env.API_PREFIX, apiRouter);

  // 5. 404 Handler for undefined routes
  app.use((req: Request, res: Response) => {
    return res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found`,
        timestamp: new Date().toISOString(),
        path: req.originalUrl
      }
    });
  });

  // 6. Global Error Handler
  app.use(errorHandlerMiddleware);

  return app;
}
