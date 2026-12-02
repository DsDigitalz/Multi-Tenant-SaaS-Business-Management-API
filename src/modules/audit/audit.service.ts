import { AuditAction } from '@prisma/client';
import { prisma } from '../../database/prisma.service';
import { getTenantContext } from '../../database/tenant-context';
import { BadRequestError } from '../../errors/app.error';
import { parsePagination } from '../../utils/pagination';

export class AuditService {
  /**
   * Retrieves paginated, immutable audit trail records for the current tenant.
   */
  public static async listAuditLogs(query: any) {
    const { tenantId } = getTenantContext();
    const { page, limit, skip } = parsePagination(query);

    let action: AuditAction | undefined;
    if (query.action !== undefined) {
      if (!Object.values(AuditAction).includes(query.action as AuditAction)) {
        throw new BadRequestError(`Invalid audit action filter '${query.action}'`);
      }
      action = query.action as AuditAction;
    }

    const entityName = typeof query.entityName === 'string' ? query.entityName.trim() : undefined;
    const userId = typeof query.userId === 'string' ? query.userId.trim() : undefined;

    const where: any = {
      tenantId,
      ...(action ? { action } : {}),
      ...(entityName ? { entityName: { equals: entityName, mode: 'insensitive' } } : {}),
      ...(userId ? { userId } : {})
    };

    if (query.startDate || query.endDate) {
      const startDate = query.startDate ? new Date(query.startDate) : undefined;
      const endDate = query.endDate ? new Date(query.endDate) : undefined;

      if (startDate && isNaN(startDate.getTime())) {
        throw new BadRequestError('Invalid startDate format');
      }
      if (endDate && isNaN(endDate.getTime())) {
        throw new BadRequestError('Invalid endDate format');
      }

      where.createdAt = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {})
      };
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, email: true }
          }
        }
      }),
      prisma.auditLog.count({ where })
    ]);

    return { logs, total, page, limit };
  }
}
