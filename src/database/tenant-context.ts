import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantContextPayload {
  tenantId: string;
  userId?: string;
  role?: string;
  permissions?: string[];
  requestId?: string;
}

export const tenantContextStorage = new AsyncLocalStorage<TenantContextPayload>();

/**
 * Retrieves the current execution tenant context.
 * Throws a fatal isolation violation error if invoked outside of an active tenant context.
 */
export function getTenantContext(): TenantContextPayload {
  const ctx = tenantContextStorage.getStore();
  if (!ctx || !ctx.tenantId) {
    throw new Error('FATAL: Tenant context missing from current execution stack. Database operation rejected.');
  }
  return ctx;
}

/**
 * Returns tenant context if available, or undefined (non-throwing).
 */
export function getOptionalTenantContext(): TenantContextPayload | undefined {
  return tenantContextStorage.getStore();
}
