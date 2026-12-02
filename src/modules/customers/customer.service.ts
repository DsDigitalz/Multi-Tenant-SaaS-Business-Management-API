import { CustomerType } from '@prisma/client';
import { prisma } from '../../database/prisma.service';
import { getTenantContext } from '../../database/tenant-context';
import { ConflictError, NotFoundError, BadRequestError } from '../../errors/app.error';
import { CreateCustomerInput, UpdateCustomerInput } from './customer.validator';
import { parsePagination } from '../../utils/pagination';

const ALLOWED_CUSTOMER_SORT_FIELDS = new Set(['createdAt', 'updatedAt', 'name', 'email', 'companyName', 'type']);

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
    let type: CustomerType | undefined;
    if (query.type !== undefined) {
      if (!Object.values(CustomerType).includes(query.type as CustomerType)) {
        throw new BadRequestError(`Invalid customer type filter '${query.type}'`);
      }
      type = query.type as CustomerType;
    }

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

    const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy : 'createdAt';
    const sortBy = ALLOWED_CUSTOMER_SORT_FIELDS.has(requestedSortBy) ? requestedSortBy : 'createdAt';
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

    const customer = await prisma.customer.findFirst({
      where: { id: customerId, tenantId }
    });

    if (!customer) {
      throw new NotFoundError(`Customer with ID '${customerId}' not found`);
    }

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
