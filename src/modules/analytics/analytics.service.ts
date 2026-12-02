import { PaymentStatus } from '@prisma/client';
import { prisma } from '../../database/prisma.service';
import { getTenantContext } from '../../database/tenant-context';

export class AnalyticsService {
  /**
   * Aggregates key business performance metrics for the active organization.
   */
  public static async getOverview() {
    const { tenantId } = getTenantContext();

    const [
      orders,
      transactions,
      customers,
      catalogItems,
      memberCount
    ] = await Promise.all([
      prisma.order.findMany({
        where: { tenantId },
        select: { status: true, totalCents: true }
      }),
      prisma.transaction.findMany({
        where: { tenantId, status: PaymentStatus.SUCCEEDED },
        select: { amountCents: true, currency: true }
      }),
      prisma.customer.findMany({
        where: { tenantId },
        select: { type: true }
      }),
      prisma.catalogItem.findMany({
        where: { tenantId },
        select: { isActive: true, stockQuantity: true, type: true }
      }),
      prisma.tenantMember.count({ where: { tenantId } })
    ]);

    // 1. Revenue
    const grossRevenueCents = transactions.reduce((sum, tx) => sum + tx.amountCents, 0);
    const currency = transactions[0]?.currency || 'USD';
    const grossFormatted = (grossRevenueCents / 100).toLocaleString('en-US', {
      style: 'currency',
      currency
    });

    // 2. Orders by Status
    const ordersByStatus: Record<string, number> = {
      DRAFT: 0,
      PENDING_PAYMENT: 0,
      PAID: 0,
      PROCESSING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      REFUNDED: 0
    };
    orders.forEach((o) => {
      ordersByStatus[o.status] = (ordersByStatus[o.status] || 0) + 1;
    });

    // 3. Customers by Type
    let individualCustomers = 0;
    let enterpriseCustomers = 0;
    customers.forEach((c) => {
      if (c.type === 'ENTERPRISE') enterpriseCustomers++;
      else individualCustomers++;
    });

    // 4. Catalog Metrics
    const activeItems = catalogItems.filter((i) => i.isActive).length;
    const totalStockOnHand = catalogItems.reduce((sum, i) => sum + i.stockQuantity, 0);

    return {
      revenue: {
        grossCents: grossRevenueCents,
        formatted: grossFormatted,
        currency
      },
      orders: {
        total: orders.length,
        byStatus: ordersByStatus
      },
      customers: {
        total: customers.length,
        individual: individualCustomers,
        enterprise: enterpriseCustomers
      },
      catalog: {
        totalItems: catalogItems.length,
        activeItems,
        totalStockOnHand
      },
      team: {
        totalMembers: memberCount
      }
    };
  }
}
