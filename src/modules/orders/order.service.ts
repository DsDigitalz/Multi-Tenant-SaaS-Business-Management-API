import { PrismaClient, OrderStatus, ItemType } from '@prisma/client';
import { getTenantContext } from '../../database/tenant-context';
import { NotFoundError, BadRequestError } from '../../errors/app.error';
import { CreateOrderInput, UpdateOrderStatusInput } from './order.validator';
import { isValidTransition } from './order-state-machine';
import { parsePagination } from '../../utils/pagination';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// Order number generator: ORD-YYYY-NNNN (sequential per tenant per year)
// ---------------------------------------------------------------------------
async function generateOrderNumber(tenantId: string, tx: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `ORD-${year}-`;

  // Count existing orders this year for this tenant to determine next sequence
  const count = await (tx as any).order.count({
    where: {
      tenantId,
      orderNumber: { startsWith: prefix }
    }
  });

  const sequence = String(count + 1).padStart(4, '0');
  return `${prefix}${sequence}`;
}

export class OrderService {
  /**
   * Creates an order atomically:
   * - Verifies customer belongs to tenant
   * - Snapshots catalog item details
   * - Decrements physical product stock (race-condition safe)
   * - Calculates subtotal, applies tax and discount
   * - Generates sequential order number
   * - All wrapped in a single Prisma transaction
   */
  public static async createOrder(input: CreateOrderInput) {
    const { tenantId, userId } = getTenantContext();

    return prisma.$transaction(async (tx) => {
      // 1. Verify customer exists and belongs to this tenant
      const customer = await (tx as any).customer.findFirst({
        where: { id: input.customerId, tenantId }
      });
      if (!customer) {
        throw new NotFoundError(`Customer '${input.customerId}' not found in your organization`);
      }

      // 2. Resolve the member who is creating the order
      const member = userId
        ? await (tx as any).tenantMember.findFirst({ where: { tenantId, userId } })
        : null;

      // 3. Process each line item
      const lineItems: {
        itemId?: string;
        itemName: string;
        unitPriceCents: number;
        quantity: number;
        subtotalCents: number;
      }[] = [];

      let subtotalCents = 0;

      for (const lineInput of input.items) {
        let resolvedName = lineInput.itemName;
        let resolvedPrice = lineInput.unitPriceCents;

        if (lineInput.itemId) {
          // Fetch catalog item and verify it belongs to this tenant
          const catalogItem = await (tx as any).catalogItem.findFirst({
            where: { id: lineInput.itemId, tenantId, isActive: true }
          });

          if (!catalogItem) {
            throw new NotFoundError(
              `Catalog item '${lineInput.itemId}' not found or inactive in your organization`
            );
          }

          // Snapshot the item name and price at time of order
          resolvedName = catalogItem.name;
          resolvedPrice = catalogItem.unitPriceCents;

          // Decrement stock only for physical products (atomic guard against negatives)
          if (catalogItem.type === ItemType.PHYSICAL_PRODUCT) {
            const updated = await (tx as any).catalogItem.updateMany({
              where: {
                id: lineInput.itemId,
                tenantId,
                stockQuantity: { gte: lineInput.quantity }
              },
              data: { stockQuantity: { decrement: lineInput.quantity } }
            });

            if (updated.count === 0) {
              throw new BadRequestError(
                `Insufficient stock for "${catalogItem.name}". ` +
                `Available: ${catalogItem.stockQuantity}, requested: ${lineInput.quantity}`
              );
            }
          }
        }

        const itemSubtotal = resolvedPrice * lineInput.quantity;
        subtotalCents += itemSubtotal;

        lineItems.push({
          itemId: lineInput.itemId,
          itemName: resolvedName,
          unitPriceCents: resolvedPrice,
          quantity: lineInput.quantity,
          subtotalCents: itemSubtotal
        });
      }

      // 4. Apply discount and tax
      const taxCents = input.taxCents ?? 0;
      const discountCents = input.discountCents ?? 0;
      const totalCents = Math.max(0, subtotalCents + taxCents - discountCents);

      // 5. Generate sequential order number
      const orderNumber = await generateOrderNumber(tenantId, tx);

      // 6. Create order and line items
      const order = await (tx as any).order.create({
        data: {
          tenantId,
          orderNumber,
          customerId: input.customerId,
          createdById: member?.id ?? null,
          status: OrderStatus.DRAFT,
          subtotalCents,
          taxCents,
          discountCents,
          totalCents,
          notes: input.notes,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          items: {
            create: lineItems
          }
        },
        include: {
          items: true,
          customer: {
            select: { id: true, name: true, email: true }
          }
        }
      });

      return order;
    });
  }

  /**
   * Lists orders for the current tenant with pagination and filters.
   */
  public static async listOrders(query: any) {
    const { tenantId } = getTenantContext();
    const { page, limit, skip } = parsePagination(query);

    const status = query.status as OrderStatus | undefined;
    const customerId = query.customerId as string | undefined;
    const search = typeof query.search === 'string' ? query.search.trim() : undefined;

    const where: any = {
      tenantId,
      ...(status ? { status } : {}),
      ...(customerId ? { customerId } : {}),
      ...(search ? { orderNumber: { contains: search, mode: 'insensitive' } } : {})
    };

    const sortBy = typeof query.sortBy === 'string' ? query.sortBy : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          customer: { select: { id: true, name: true, email: true } },
          _count: { select: { items: true, transactions: true } }
        }
      }),
      prisma.order.count({ where })
    ]);

    return { orders, total, page, limit };
  }

  /**
   * Retrieves a single order with all line items and transactions.
   */
  public static async getOrderById(orderId: string) {
    const { tenantId } = getTenantContext();

    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: {
        items: true,
        transactions: {
          orderBy: { createdAt: 'desc' }
        },
        customer: true,
        createdBy: {
          include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } }
        }
      }
    });

    if (!order) {
      throw new NotFoundError(`Order '${orderId}' not found`);
    }

    return order;
  }

  /**
   * Transitions an order through the state machine with validation.
   */
  public static async updateOrderStatus(orderId: string, input: UpdateOrderStatusInput) {
    const { tenantId } = getTenantContext();

    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId }
    });

    if (!order) {
      throw new NotFoundError(`Order '${orderId}' not found`);
    }

    if (!isValidTransition(order.status, input.status)) {
      throw new BadRequestError(
        `Invalid order state transition: '${order.status}' → '${input.status}'. ` +
        `Allowed next states: [${(require('./order-state-machine').VALID_ORDER_TRANSITIONS[order.status] ?? []).join(', ')}]`
      );
    }

    const completedAt =
      input.status === OrderStatus.COMPLETED ? new Date() : order.completedAt ?? undefined;

    const updated = await prisma.order.update({
      where: { id: orderId },
      data: {
        status: input.status,
        ...(completedAt ? { completedAt } : {})
      },
      include: {
        customer: { select: { id: true, name: true } }
      }
    });

    return updated;
  }

  /**
   * Cancels an order and restores inventory for physical items.
   */
  public static async cancelOrder(orderId: string) {
    const { tenantId } = getTenantContext();

    return prisma.$transaction(async (tx) => {
      const order = await (tx as any).order.findFirst({
        where: { id: orderId, tenantId },
        include: { items: true }
      });

      if (!order) {
        throw new NotFoundError(`Order '${orderId}' not found`);
      }

      if (!isValidTransition(order.status, 'CANCELLED')) {
        throw new BadRequestError(
          `Order in status '${order.status}' cannot be cancelled`
        );
      }

      // Restore stock for catalog-linked items
      for (const item of order.items) {
        if (item.itemId) {
          const catalogItem = await (tx as any).catalogItem.findFirst({
            where: { id: item.itemId, tenantId }
          });
          if (catalogItem && catalogItem.type === ItemType.PHYSICAL_PRODUCT) {
            await (tx as any).catalogItem.update({
              where: { id: item.itemId },
              data: { stockQuantity: { increment: item.quantity } }
            });
          }
        }
      }

      const cancelled = await (tx as any).order.update({
        where: { id: orderId },
        data: { status: OrderStatus.CANCELLED }
      });

      return { ...cancelled, stockRestored: true };
    });
  }
}
