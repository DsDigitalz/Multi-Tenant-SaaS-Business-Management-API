import { Request, Response, NextFunction } from 'express';
import { AuditAction } from '@prisma/client';
import { getOptionalTenantContext } from '../database/tenant-context';
import { AuditProducer } from '../queues/producers/audit.producer';
import { env } from '../config/env.config';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'apikey',
  'authorization',
  'creditcard',
  'cvv'
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Strips sensitive credentials from data payload before audit logging.
 */
export function sanitizeAuditData(data: any): any {
  if (!data || typeof data !== 'object') {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map(sanitizeAuditData);
  }

  const sanitized: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object') {
      sanitized[key] = sanitizeAuditData(value);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

/**
 * Extracts resource entity name and entity ID reliably from the full request URL.
 */
function resolveAuditTarget(originalUrl: string, fallbackId?: string): { entityName: string; entityId: string } {
  const pathOnly = originalUrl.split('?')[0];
  const withoutPrefix = pathOnly.startsWith(env.API_PREFIX)
    ? pathOnly.slice(env.API_PREFIX.length)
    : pathOnly;
  const segments = withoutPrefix.split('/').filter(Boolean);

  const uuidSegment = segments.find((seg) => UUID_REGEX.test(seg));
  const resourceSegment = segments.find((seg) => !UUID_REGEX.test(seg)) || 'Unknown';
  const entityName = resourceSegment.charAt(0).toUpperCase() + resourceSegment.slice(1);
  const entityId = fallbackId || uuidSegment || 'collection';

  return { entityName, entityId };
}

/**
 * Automatic audit logging middleware for mutating operations.
 */
export function auditTrailMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    // Only capture state-mutating HTTP methods
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      return next();
    }

    // Do not audit public auth logins or public webhooks directly via middleware
    if (req.originalUrl.includes('/auth/login') || req.originalUrl.includes('/webhook')) {
      return next();
    }

    res.on('finish', () => {
      // Only log successful operations (2xx status codes)
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const ctx = getOptionalTenantContext();
        const tenantId = req.tenantId || ctx?.tenantId;
        if (!tenantId) return;

        const userId = req.user?.userId || ctx?.userId;

        let action: AuditAction = AuditAction.UPDATE;
        if (req.method === 'POST') action = AuditAction.CREATE;
        if (req.method === 'DELETE') action = AuditAction.DELETE;

        const { entityName, entityId } = resolveAuditTarget(
          req.originalUrl,
          (res.locals?.createdId as string) || (req.params?.id as string)
        );

        const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
        const userAgent = req.headers['user-agent'];

        AuditProducer.logEvent({
          tenantId,
          userId,
          action,
          entityName,
          entityId,
          newValues: req.method !== 'DELETE' ? sanitizeAuditData(req.body) : undefined,
          ipAddress,
          userAgent
        }).catch((err) => {
          if (process.env.NODE_ENV !== 'test') {
            console.warn('[AuditMiddleware] Non-fatal log dispatch warning:', err.message);
          }
        });
      }
    });

    next();
  };
}
