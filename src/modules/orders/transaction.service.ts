import { PaymentStatus } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../database/prisma.service';
import { getTenantContext } from '../../database/tenant-context';
import { NotFoundError, BadRequestError } from '../../errors/app.error';
import { CreateTransactionInput } from './order.validator';
import { parsePagination } from '../../utils/pagination';
import { EmailProducer } from '../../queues/producers/email.producer';

function formatCurrencyCents(amountCents: number, currency = 'USD'): string {
  try {
    return (amountCents / 100).toLocaleString('en-US', {
      style: 'currency',
      currency
    });
  } catch {
    return `$${(amountCents / 100).toFixed(2)}`;
  }
}

export class TransactionService {
  /**
   * Records a payment transaction for an order.
   * Idempotency: each transaction gets a unique reference code (tenantId + UUID).
   * When a transaction is SUCCEEDED, the order status is auto-advanced to PAID
   * and an order confirmation receipt is queued asynchronously.
   */
  public static async createTransaction(input: CreateTransactionInput) {
    const { tenantId } = getTenantContext();

    const order = await prisma.order.findFirst({
      where: { id: input.orderId, tenantId },
      include: {
        customer: { select: { name: true, email: true } },
        _count: { select: { items: true } }
      }
    });

    if (!order) {
      throw new NotFoundError(`Order '${input.orderId}' not found`);
    }

    if (['PAID', 'PROCESSING', 'COMPLETED', 'CANCELLED', 'REFUNDED'].includes(order.status)) {
      throw new BadRequestError(`Cannot record payment on a '${order.status}' order`);
    }

    const shortTenantId = tenantId.replace(/-/g, '').substring(0, 8).toUpperCase();
    const referenceCode = `TXN-${shortTenantId}-${uuidv4().replace(/-/g, '').substring(0, 10).toUpperCase()}`;

    const transaction = await prisma.$transaction(async (tx) => {
      const txRecord = await tx.transaction.create({
        data: {
          tenantId,
          orderId: input.orderId,
          referenceCode,
          status: input.paidAt ? PaymentStatus.SUCCEEDED : PaymentStatus.PENDING,
          method: input.method,
          amountCents: input.amountCents,
          currency: input.currency,
          externalTxId: input.externalTxId ?? null,
          paidAt: input.paidAt ? new Date(input.paidAt) : null
        }
      });

      if (input.paidAt && (order.status === 'PENDING_PAYMENT' || order.status === 'DRAFT')) {
        await tx.order.update({
          where: { id: input.orderId },
          data: { status: 'PAID' }
        });
      }

      return txRecord;
    });

    if (transaction.status === PaymentStatus.SUCCEEDED && order.customer?.email) {
      EmailProducer.dispatchOrderReceiptEmail(
        order.customer.email,
        order.orderNumber,
        order.customer.name,
        formatCurrencyCents(order.totalCents, input.currency),
        order._count.items || 1
      ).catch((err) => {
        if (process.env.NODE_ENV !== 'test') {
          console.warn('[TransactionService] Receipt email dispatch warning:', err.message);
        }
      });
    }

    return transaction;
  }

  /**
   * Lists all transactions for the current tenant with optional order filter.
   */
  public static async listTransactions(query: any) {
    const { tenantId } = getTenantContext();
    const { page, limit, skip } = parsePagination(query);

    const orderId = typeof query.orderId === 'string' ? query.orderId : undefined;
    let status: PaymentStatus | undefined;
    if (query.status !== undefined) {
      if (!Object.values(PaymentStatus).includes(query.status as PaymentStatus)) {
        throw new BadRequestError(`Invalid payment status filter '${query.status}'`);
      }
      status = query.status as PaymentStatus;
    }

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

    if (transaction.status === PaymentStatus.SUCCEEDED && newStatus !== PaymentStatus.REFUNDED) {
      throw new BadRequestError('A succeeded transaction can only transition to REFUNDED');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const txUpdated = await tx.transaction.update({
        where: { id: transactionId },
        data: {
          status: newStatus,
          ...(newStatus === PaymentStatus.SUCCEEDED ? { paidAt: new Date() } : {}),
          ...(externalTxId ? { externalTxId } : {})
        }
      });

      if (newStatus === PaymentStatus.SUCCEEDED) {
        const order = await tx.order.findFirst({
          where: { id: transaction.orderId, tenantId }
        });
        if (order?.status === 'PENDING_PAYMENT' || order?.status === 'DRAFT') {
          await tx.order.update({
            where: { id: transaction.orderId },
            data: { status: 'PAID' }
          });
        }
      }

      return txUpdated;
    });

    if (newStatus === PaymentStatus.SUCCEEDED) {
      const order = await prisma.order.findFirst({
        where: { id: transaction.orderId, tenantId },
        include: {
          customer: { select: { name: true, email: true } },
          _count: { select: { items: true } }
        }
      });
      if (order?.customer?.email) {
        EmailProducer.dispatchOrderReceiptEmail(
          order.customer.email,
          order.orderNumber,
          order.customer.name,
          formatCurrencyCents(order.totalCents, transaction.currency),
          order._count.items || 1
        ).catch((err) => {
          if (process.env.NODE_ENV !== 'test') {
            console.warn('[TransactionService] Receipt email dispatch warning:', err.message);
          }
        });
      }
    }

    return updated;
  }
}
