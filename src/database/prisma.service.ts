import { PrismaClient } from '@prisma/client';
import { getTenantContext, getOptionalTenantContext } from './tenant-context';
import { TenantViolationError } from '../errors/app.error';

/**
 * Models that are strictly scoped to a tenant.
 * Any query on these models requires a valid tenant context in the AsyncLocalStorage store.
 */
export const TENANT_SCOPED_MODELS = [
  'Customer',
  'CatalogItem',
  'Category',
  'Order',
  'OrderItem',
  'Transaction',
  'AuditLog',
  'Role',
  'TenantMember',
  'TenantInvitation'
] as const;

export type TenantScopedModel = (typeof TENANT_SCOPED_MODELS)[number];

const basePrisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
});

export const prisma = basePrisma.$extends({
  name: 'tenant-scoping-extension',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        // If not a tenant-scoped model (e.g., Tenant, SubscriptionPlan, User), allow standard operation
        if (!model || !TENANT_SCOPED_MODELS.includes(model as TenantScopedModel)) {
          return query(args);
        }

        const context = getOptionalTenantContext();
        if (!context?.tenantId) {
          throw new TenantViolationError(
            `Data isolation breach prevented: Operation '${operation}' on model '${model}' attempted without active tenant context.`
          );
        }

        const opArgs = (args || {}) as Record<string, any>;
        const tenantId = context.tenantId;

        // Auto-inject tenantId into query filter criteria
        if (
          [
            'findFirst',
            'findFirstOrThrow',
            'findMany',
            'count',
            'aggregate',
            'groupBy',
            'update',
            'updateMany',
            'delete',
            'deleteMany'
          ].includes(operation)
        ) {
          opArgs.where = {
            ...(opArgs.where || {}),
            tenantId
          };
        }

        // Auto-inject tenantId into creation mutations
        if (operation === 'create') {
          opArgs.data = {
            ...(opArgs.data || {}),
            tenantId
          };
        }

        if (operation === 'createMany') {
          if (Array.isArray(opArgs.data)) {
            opArgs.data = opArgs.data.map((item: any) => ({
              ...item,
              tenantId
            }));
          }
        }

        if (operation === 'upsert') {
          opArgs.where = {
            ...(opArgs.where || {}),
            tenantId
          };
          opArgs.create = {
            ...(opArgs.create || {}),
            tenantId
          };
          opArgs.update = {
            ...(opArgs.update || {})
          };
        }

        return query(opArgs as any);
      }
    }
  }
});

export default prisma;
