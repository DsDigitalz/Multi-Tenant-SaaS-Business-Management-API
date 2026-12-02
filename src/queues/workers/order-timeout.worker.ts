import { OrderStatus, ItemType } from '@prisma/client';
import { basePrisma } from '../../database/prisma.service';

export interface CleanupResult {
  ordersCancelled: number;
  itemsRestocked: number;
}

export class OrderTimeoutProcessor {
  /**
   * Scans for orders in 'PENDING_PAYMENT' or 'DRAFT' status created more than timeoutMinutes ago.
   * Atomically transitions each expired order to CANCELLED and releases reserved inventory back to catalog.
   */
  public static async cancelExpiredOrders(timeoutMinutes = 30): Promise<CleanupResult> {
    const cutoffDate = new Date(Date.now() - timeoutMinutes * 60 * 1000);

    const expiredOrders = await basePrisma.order.findMany({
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
      await basePrisma.$transaction(async (tx) => {
        // Atomic conditional status transition prevents concurrent worker double-restocking
        const updated = await tx.order.updateMany({
          where: {
            id: order.id,
            status: { in: [OrderStatus.DRAFT, OrderStatus.PENDING_PAYMENT] }
          },
          data: {
            status: OrderStatus.CANCELLED,
            notes:
              (order.notes ? order.notes + '\n' : '') +
              `[System]: Automatically cancelled due to payment timeout (${timeoutMinutes}m expired).`
          }
        });

        if (updated.count === 0) {
          return;
        }

        // Restock physical products only after transition succeeds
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

        ordersCancelled++;
      });
    }

    return { ordersCancelled, itemsRestocked };
  }
}
