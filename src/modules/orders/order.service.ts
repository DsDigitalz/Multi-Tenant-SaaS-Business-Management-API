import { OrderStatus, ItemType } from '@prisma/client';
import { prisma } from '../../database/prisma.service';
import { getTenantContext } from '../../database/tenant-context';
import { NotFoundError, BadRequestError } from '../../errors/app.error';
import { CreateOrderInput, UpdateOrderStatusInput } from './order.validator';
import { isValidTransition, VALID_ORDER_TRANSITIONS } from './order-state-machine';
import { parsePagination } from '../../utils/pagination';

const ALLOWED_ORDER_SORT_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'orderNumber',
  'totalCents',
  'status',
  'dueDate'
]);

// ---------------------------------------------------------------------------
// Order number generator: ORD-YYYY-NNNN (sequential per tenant per year)
// ---------------------------------------------------------------------------
async function generateOrderNumber(tenantId: string, tx: any): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `ORD-${year}-`;

  const lastOrder = await tx.order.findFirst({
    where: {
      tenantId,
      orderNumber: { startsWith: prefix }
    },
    orderBy: { orderNumber: 'desc' },
    select: { orderNumber: true }
  });

  const lastSeq = lastOrder
    ? parseInt(lastOrder.orderNumber.slice(prefix.length), 10) || 0
    : 0;
  const sequence = String(lastSeq + 1).padStart(4, '0');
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
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, tenantId }
      });
      if (!customer) {
        throw new NotFoundError(`Customer '${input.customerId}' not found in your organization`);
      }

      // 2. Resolve the member who is creating the order
      const member = userId
        ? await tx.tenantMember.findFirst({ where: { tenantId, userId } })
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
          const catalogItem = await tx.catalogItem.findFirst({
            where: { id: lineInput.itemId, tenantId, isActive: true }
          });

          if (!catalogItem) {
            throw new NotFoundError(
              `Catalog item '${lineInput.itemId}' not found or inactive in your organization`
            );
          }

          resolvedName = catalogItem.name;
          resolvedPrice = catalogItem.unitPriceCents;

          if (catalogItem.type === ItemType.PHYSICAL_PRODUCT) {
            const updated = await tx.catalogItem.updateMany({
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
      const order = await tx.order.create({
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

    let status: OrderStatus | undefined;
    if (query.status !== undefined) {
      if (!Object.values(OrderStatus).includes(query.status as OrderStatus)) {
        throw new BadRequestError(`Invalid order status filter '${query.status}'`);
      }
      status = query.status as OrderStatus;
    }

    const customerId = typeof query.customerId === 'string' ? query.customerId : undefined;
    const search = typeof query.search === 'string' ? query.search.trim() : undefined;

    const where: any = {
      tenantId,
      ...(status ? { status } : {}),
      ...(customerId ? { customerId } : {}),
      ...(search ? { orderNumber: { contains: search, mode: 'insensitive' } } : {})
    };

    const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy : 'createdAt';
    const sortBy = ALLOWED_ORDER_SORT_FIELDS.has(requestedSortBy) ? requestedSortBy : 'createdAt';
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
   * Delegates cancellation to cancelOrder so reserved inventory is always restored.
   */
  public static async updateOrderStatus(orderId: string, input: UpdateOrderStatusInput) {
    if (input.status === OrderStatus.CANCELLED) {
      return OrderService.cancelOrder(orderId);
    }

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
          `Allowed next states: [${(VALID_ORDER_TRANSITIONS[order.status] ?? []).join(', ')}]`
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
      const order = await tx.order.findFirst({
        where: { id: orderId, tenantId },
        include: { items: true }
      });

      if (!order) {
        throw new NotFoundError(`Order '${orderId}' not found`);
      }

      if (!isValidTransition(order.status, 'CANCELLED')) {
        throw new BadRequestError(`Order in status '${order.status}' cannot be cancelled`);
      }

      // Restore stock for catalog-linked physical products
      for (const item of order.items) {
        if (item.itemId) {
          const catalogItem = await tx.catalogItem.findFirst({
            where: { id: item.itemId, tenantId }
          });
          if (catalogItem && catalogItem.type === ItemType.PHYSICAL_PRODUCT) {
            await tx.catalogItem.update({
              where: { id: item.itemId },
              data: { stockQuantity: { increment: item.quantity } }
            });
          }
        }
      }

      const cancelled = await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.CANCELLED }
      });

      return { ...cancelled, stockRestored: true };
    });
  }
}
