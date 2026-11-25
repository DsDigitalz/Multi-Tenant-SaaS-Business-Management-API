import { PrismaClient } from '@prisma/client';
import { getTenantContext } from '../../database/tenant-context';
import { ConflictError, NotFoundError } from '../../errors/app.error';
import { CreateCustomerInput, UpdateCustomerInput } from './customer.validator';
import { parsePagination } from '../../utils/pagination';

const prisma = new PrismaClient();

export class CustomerService {
  public static async createCustomer(input: CreateCustomerInput) {
    const { tenantId } = getTenantContext();

    const existing = await prisma.customer.findFirst({
      where: {
        tenantId,
        email: input.email.toLowerCase()
      }
    });

    if (existing) {
      throw new ConflictError('A customer with this email already exists in your organization');
    }

    const customer = await prisma.customer.create({
      data: {
        ...input,
        email: input.email.toLowerCase(),
        tenantId
      }
    });

    return customer;
  }

  public static async listCustomers(query: any) {
    const { tenantId } = getTenantContext();
    const { page, limit, skip } = parsePagination(query);

    const search = typeof query.search === 'string' ? query.search.trim() : undefined;
    const type = query.type;

    const where: any = {
      tenantId,
      ...(type ? { type } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { companyName: { contains: search, mode: 'insensitive' } }
            ]
          }
        : {})
    };

    const sortBy = typeof query.sortBy === 'string' ? query.sortBy : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder }
      }),
      prisma.customer.count({ where })
    ]);

    return { customers, total, page, limit };
  }

  public static async getCustomerById(customerId: string) {
    const { tenantId } = getTenantContext();

    const customer = await prisma.customer.findFirst({
      where: {
        id: customerId,
        tenantId
      },
      include: {
        orders: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalCents: true,
            createdAt: true
          }
        }
      }
    });

    if (!customer) {
      throw new NotFoundError(`Customer with ID '${customerId}' not found`);
    }

    return customer;
  }

  public static async updateCustomer(customerId: string, input: UpdateCustomerInput) {
    const { tenantId } = getTenantContext();

    // Verify customer exists and belongs to this tenant
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, tenantId }
    });

    if (!customer) {
      throw new NotFoundError(`Customer with ID '${customerId}' not found`);
    }

    // If changing email, check uniqueness
    if (input.email && input.email.toLowerCase() !== customer.email) {
      const emailConflict = await prisma.customer.findFirst({
        where: {
          tenantId,
          email: input.email.toLowerCase(),
          id: { not: customerId }
        }
      });
      if (emailConflict) {
        throw new ConflictError('A customer with this email already exists in your organization');
      }
    }

    const updated = await prisma.customer.update({
      where: { id: customerId },
      data: {
        ...input,
        ...(input.email ? { email: input.email.toLowerCase() } : {})
      }
    });

    return updated;
  }

  public static async deleteCustomer(customerId: string) {
    const { tenantId } = getTenantContext();

    const customer = await prisma.customer.findFirst({
      where: { id: customerId, tenantId }
    });

    if (!customer) {
      throw new NotFoundError(`Customer with ID '${customerId}' not found`);
    }

    await prisma.customer.delete({
      where: { id: customerId }
    });

    return { deleted: true };
  }
}
