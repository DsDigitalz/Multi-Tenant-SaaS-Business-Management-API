import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { getTenantContext } from '../database/tenant-context';
import { QuotaExceededError, NotFoundError } from '../errors/app.error';

const prisma = new PrismaClient();

export type QuotaResource = 'employees' | 'customers' | 'products';

interface QuotaCheckResult {
  allowed: boolean;
  currentCount: number;
  limit: number;
  resource: QuotaResource;
}

/**
 * Programmatic check to verify if a tenant has capacity for an additional resource.
 */
export async function checkTenantQuota(
  tenantId: string,
  resource: QuotaResource
): Promise<QuotaCheckResult> {
  const subscription = await prisma.tenantSubscription.findUnique({
    where: { tenantId },
    include: { plan: true }
  });

  if (!subscription || !subscription.plan) {
    throw new NotFoundError('Active subscription plan not found for this organization');
  }

  const plan = subscription.plan;
  let currentCount = 0;
  let limit = 0;

  switch (resource) {
    case 'employees':
      currentCount = await prisma.tenantMember.count({ where: { tenantId } });
      limit = plan.maxEmployees;
      break;
    case 'customers':
      currentCount = await prisma.customer.count({ where: { tenantId } });
      limit = plan.maxCustomers;
      break;
    case 'products':
      currentCount = await prisma.catalogItem.count({ where: { tenantId } });
      limit = plan.maxProducts;
      break;
  }

  return {
    allowed: currentCount < limit,
    currentCount,
    limit,
    resource
  };
}

/**
 * Express middleware that blocks resource creation if the organization's plan limit is reached.
 */
export function checkQuota(resource: QuotaResource) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tenantId } = getTenantContext();
      const quota = await checkTenantQuota(tenantId, resource);

      if (!quota.allowed) {
        throw new QuotaExceededError(
          `Plan quota exceeded for ${resource}: Organization currently has ${quota.currentCount} of ${quota.limit} maximum allowed. Please upgrade your subscription plan to add more.`,
          {
            resource,
            currentCount: quota.currentCount,
            limit: quota.limit
          }
        );
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
