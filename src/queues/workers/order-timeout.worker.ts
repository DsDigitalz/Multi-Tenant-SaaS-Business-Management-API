import { PrismaClient, OrderStatus, ItemType } from '@prisma/client';

const prisma = new PrismaClient();

export interface CleanupResult {
  ordersCancelled: number;
  itemsRestocked: number;
}

export class OrderTimeoutProcessor {
  /**
   * Scans for orders in 'PENDING_PAYMENT' or 'DRAFT' status created more than timeoutMinutes ago.
   * Cancels them and releases reserved inventory back to catalog.
   */
  public static async cancelExpiredOrders(timeoutMinutes = 30): Promise<CleanupResult> {
    const cutoffDate = new Date(Date.now() - timeoutMinutes * 60 * 1000);

    // Find expired pending orders
    const expiredOrders = await prisma.order.findMany({
      where: {
        status: { in: [OrderStatus.DRAFT, OrderStatus.PENDING_PAYMENT] },
        createdAt: { lt: cutoffDate }
      },
      include: {
        items: true
      }
    });

    let ordersCancelled = 0;
    let itemsRestocked = 0;

    for (const order of expiredOrders) {
      await prisma.$transaction(async (tx) => {
        // 1. Restock physical products
        for (const lineItem of order.items) {
          if (lineItem.itemId) {
            const item = await tx.catalogItem.findUnique({
              where: { id: lineItem.itemId }
            });
            if (item && item.type === ItemType.PHYSICAL_PRODUCT) {
              await tx.catalogItem.update({
                where: { id: lineItem.itemId },
                data: { stockQuantity: { increment: lineItem.quantity } }
              });
              itemsRestocked += lineItem.quantity;
            }
          }
        }

        // 2. Mark order as CANCELLED
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: OrderStatus.CANCELLED,
            notes: (order.notes ? order.notes + '\n' : '') + '[System]: Automatically cancelled due to payment timeout (30m expired).'
          }
        });

        ordersCancelled++;
      });
    }

    return { ordersCancelled, itemsRestocked };
  }
}
