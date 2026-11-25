import { Request, Response, NextFunction } from 'express';
import { getTenantContext } from '../database/tenant-context';
import { ForbiddenError, UnauthorizedError } from '../errors/app.error';

export function requirePermissions(...requiredPermissions: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    let context;
    try {
      context = getTenantContext();
    } catch {
      return next(new UnauthorizedError('Authentication required to verify permissions'));
    }

    if (!context.role) {
      return next(new ForbiddenError('No role associated with authenticated context'));
    }

    // Tenant OWNER possesses unconditional bypass permissions within their tenant
    if (context.role === 'OWNER') {
      return next();
    }

    const userPermissions = context.permissions || [];
    const missingPermissions = requiredPermissions.filter(
      (perm) => !userPermissions.includes(perm)
    );

    if (missingPermissions.length > 0) {
      return next(
        new ForbiddenError(
          `Access denied. Missing required permissions: [${missingPermissions.join(', ')}]`
        )
      );
    }

    next();
  };
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    let context;
    try {
      context = getTenantContext();
    } catch {
      return next(new UnauthorizedError('Authentication required to verify role'));
    }

    if (!context.role || !allowedRoles.includes(context.role)) {
      return next(
        new ForbiddenError(
          `Access denied. Allowed roles: [${allowedRoles.join(', ')}]. Current role: ${context.role}`
        )
      );
    }

    next();
  };
}
