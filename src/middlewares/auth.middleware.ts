import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { TokenService, JwtUserPayload } from '../services/token/token.service';
import { tenantContextStorage, TenantContextPayload } from '../database/tenant-context';
import { UnauthorizedError, ForbiddenError } from '../errors/app.error';

declare global {
  namespace Express {
    interface Request {
      user?: JwtUserPayload;
      tenantId?: string;
    }
  }
}

export function authenticateUser(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new UnauthorizedError('Missing or malformed Authorization header'));
  }

  const token = authHeader.substring(7);
  let decodedUser: JwtUserPayload;

  try {
    decodedUser = TokenService.verifyAccessToken(token);
  } catch (err) {
    return next(err);
  }

  // Cross-tenant spoofing check: If an explicit X-Tenant-ID header was sent, verify it matches the user's token tenant
  const requestedTenant = req.headers['x-tenant-id'];
  if (
    requestedTenant &&
    typeof requestedTenant === 'string' &&
    requestedTenant !== decodedUser.tenantId
  ) {
    return next(
      new ForbiddenError('Tenant mismatch: Token is not authorized for the requested tenant')
    );
  }

  req.user = decodedUser;
  req.tenantId = decodedUser.tenantId;

  // Propagate to AsyncLocalStorage context
  const currentContext = tenantContextStorage.getStore() || ({} as TenantContextPayload);
  const updatedContext: TenantContextPayload = {
    ...currentContext,
    tenantId: decodedUser.tenantId,
    userId: decodedUser.userId,
    role: decodedUser.role,
    permissions: decodedUser.permissions,
    requestId: (req as any).requestId || crypto.randomUUID()
  };

  tenantContextStorage.run(updatedContext, () => {
    next();
  });
}
