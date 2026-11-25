import { PrismaClient, PaymentStatus } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { getTenantContext } from '../../database/tenant-context';
import { NotFoundError, BadRequestError } from '../../errors/app.error';
import { CreateTransactionInput } from './order.validator';
import { parsePagination } from '../../utils/pagination';

const prisma = new PrismaClient();

export class TransactionService {
  /**
   * Records a payment transaction for an order.
   * Idempotency: each transaction gets a unique reference code (tenantId + UUID).
   * When a transaction is SUCCEEDED, the order status is auto-advanced to PAID.
   */
  public static async createTransaction(input: CreateTransactionInput) {
    const { tenantId } = getTenantContext();

    // Verify the order belongs to this tenant
    const order = await prisma.order.findFirst({
      where: { id: input.orderId, tenantId }
    });

    if (!order) {
      throw new NotFoundError(`Order '${input.orderId}' not found`);
    }

    if (order.status === 'CANCELLED' || order.status === 'REFUNDED') {
      throw new BadRequestError(
        `Cannot record payment on a '${order.status}' order`
      );
    }

    // Generate idempotent reference code scoped to tenant
    const shortTenantId = tenantId.replace(/-/g, '').substring(0, 8).toUpperCase();
    const referenceCode = `TXN-${shortTenantId}-${uuidv4().replace(/-/g, '').substring(0, 10).toUpperCase()}`;

    const transaction = await prisma.$transaction(async (tx) => {
      const txRecord = await (tx as any).transaction.create({
        data: {
          tenantId,
          orderId: input.orderId,
          referenceCode,
          status: PaymentStatus.PENDING,
          method: input.method,
          amountCents: input.amountCents,
          currency: input.currency,
          externalTxId: input.externalTxId ?? null,
          paidAt: input.paidAt ? new Date(input.paidAt) : null
        }
      });

      // If payment is immediately marked as paid, advance order status to PAID
      if (input.paidAt) {
        const currentOrder = await (tx as any).order.findFirst({
          where: { id: input.orderId, tenantId }
        });

        if (currentOrder?.status === 'PENDING_PAYMENT' || currentOrder?.status === 'DRAFT') {
          await (tx as any).order.update({
            where: { id: input.orderId },
            data: {
              status: 'PAID'
            }
          });
        }

        await (tx as any).transaction.update({
          where: { id: txRecord.id },
          data: { status: PaymentStatus.SUCCEEDED }
        });

        return { ...txRecord, status: PaymentStatus.SUCCEEDED };
      }

      return txRecord;
    });

    return transaction;
  }

  /**
   * Lists all transactions for the current tenant with optional order filter.
   */
  public static async listTransactions(query: any) {
    const { tenantId } = getTenantContext();
    const { page, limit, skip } = parsePagination(query);

    const orderId = query.orderId as string | undefined;
    const status = query.status as PaymentStatus | undefined;

    const where: any = {
      tenantId,
      ...(orderId ? { orderId } : {}),
      ...(status ? { status } : {})
    };

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          order: {
            select: { id: true, orderNumber: true, status: true, totalCents: true }
          }
        }
      }),
      prisma.transaction.count({ where })
    ]);

    return { transactions, total, page, limit };
  }

  /**
   * Retrieves a single transaction by ID.
   */
  public static async getTransactionById(transactionId: string) {
    const { tenantId } = getTenantContext();

    const transaction = await prisma.transaction.findFirst({
      where: { id: transactionId, tenantId },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalCents: true,
            customer: { select: { id: true, name: true, email: true } }
          }
        }
      }
    });

    if (!transaction) {
      throw new NotFoundError(`Transaction '${transactionId}' not found`);
    }

    return transaction;
  }

  /**
   * Updates a transaction's status (e.g. PENDING → SUCCEEDED or FAILED).
   */
  public static async updateTransactionStatus(
    transactionId: string,
    newStatus: PaymentStatus,
    externalTxId?: string
  ) {
    const { tenantId } = getTenantContext();

    const transaction = await prisma.transaction.findFirst({
      where: { id: transactionId, tenantId }
    });

    if (!transaction) {
      throw new NotFoundError(`Transaction '${transactionId}' not found`);
    }

    if (transaction.status === PaymentStatus.SUCCEEDED) {
      throw new BadRequestError('A succeeded transaction cannot be modified');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const txUpdated = await (tx as any).transaction.update({
        where: { id: transactionId },
        data: {
          status: newStatus,
          ...(newStatus === PaymentStatus.SUCCEEDED ? { paidAt: new Date() } : {}),
          ...(externalTxId ? { externalTxId } : {})
        }
      });

      // Auto-advance order to PAID on success
      if (newStatus === PaymentStatus.SUCCEEDED) {
        const order = await (tx as any).order.findFirst({
          where: { id: transaction.orderId, tenantId }
        });
        if (order?.status === 'PENDING_PAYMENT' || order?.status === 'DRAFT') {
          await (tx as any).order.update({
            where: { id: transaction.orderId },
            data: { status: 'PAID' }
          });
        }
      }

      return txUpdated;
    });

    return updated;
  }
}
