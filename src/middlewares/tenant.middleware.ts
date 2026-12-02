import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { tenantContextStorage, TenantContextPayload } from '../database/tenant-context';
import { BadRequestError, UnauthorizedError } from '../errors/app.error';

/**
 * Tenant resolution middleware:
 * Extracts tenant identification via:
 * 1. Request header 'X-Tenant-ID' (UUID or Slug)
 * 2. Host subdomain (e.g. acme.nexusapi.local -> 'acme')
 * 3. Fallback / Default development tenant when configured
 *
 * Sets up AsyncLocalStorage context for all downstream handlers.
 */
export function tenantContextMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    let tenantIdentifier: string | undefined = undefined;

    // 1. Check explicit header
    const headerTenant = req.headers['x-tenant-id'];
    if (typeof headerTenant === 'string' && headerTenant.trim()) {
      tenantIdentifier = headerTenant.trim();
    }

    // 2. Check Subdomain (if host is available)
    if (!tenantIdentifier && req.headers.host) {
      const hostParts = req.headers.host.split('.');
      if (hostParts.length > 2) {
        const potentialSubdomain = hostParts[0].toLowerCase();
        if (potentialSubdomain !== 'www' && potentialSubdomain !== 'api') {
          tenantIdentifier = potentialSubdomain;
        }
      }
    }

    // 3. Fallback to query param for development/testing if header not passed
    if (!tenantIdentifier && req.query.tenantId && typeof req.query.tenantId === 'string') {
      tenantIdentifier = req.query.tenantId;
    }

    // Pass through if public root, health, docs, or unauthenticated auth routes
    const isPublicRoute =
      req.path === '/' ||
      req.path === '/health' ||
      req.path.startsWith('/docs') ||
      req.path.startsWith('/auth') ||
      req.baseUrl.endsWith('/auth') ||
      req.originalUrl.includes('/api/v1/auth/login') ||
      req.originalUrl.includes('/api/v1/auth/register') ||
      req.originalUrl.includes('/api/v1/auth/refresh') ||
      req.originalUrl.includes('/api/v1/members/accept-invite') ||
      req.originalUrl.includes('/api/v1/billing/webhook') ||
      req.originalUrl.includes('/api/v1/billing/plans');

    if (!tenantIdentifier && isPublicRoute) {
      return next();
    }

    // In local dev/testing, if still undefined, use the default tenant ID from environment
    if (!tenantIdentifier && process.env.DEFAULT_TENANT_ID) {
      tenantIdentifier = process.env.DEFAULT_TENANT_ID;
    }

    if (!tenantIdentifier) {
      return next(new BadRequestError('Tenant context required: missing X-Tenant-ID header or valid subdomain'));
    }

    const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID();

    const payload: TenantContextPayload = {
      tenantId: tenantIdentifier,
      requestId
    };

    // Store in Express request for easy access in controllers
    (req as any).tenantId = tenantIdentifier;
    (req as any).requestId = requestId;

    // Run next middleware inside the AsyncLocalStorage scope
    tenantContextStorage.run(payload, () => {
      next();
    });
  };
}
