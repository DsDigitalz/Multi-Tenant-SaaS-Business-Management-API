import { AuditAction } from '@prisma/client';
import { basePrisma } from '../../database/prisma.service';
import { getAuditQueue } from '../queue.registry';

export interface AuditJobData {
  tenantId: string;
  userId?: string;
  action: AuditAction;
  entityName: string;
  entityId: string;
  oldValues?: Record<string, any>;
  newValues?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export class AuditProducer {
  /**
   * Enqueues an audit trail event for asynchronous non-blocking storage in PostgreSQL.
   */
  public static async logEvent(data: AuditJobData): Promise<string> {
    try {
      const queue = getAuditQueue();
      const job = await queue.add('audit-entry', data, {
        attempts: 2,
        backoff: { type: 'fixed', delay: 1000 }
      });
      return job.id ? String(job.id) : `audit_${Date.now()}`;
    } catch (err: any) {
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[AuditProducer] Redis queue unavailable, writing directly:', err.message);
      }
      try {
        const record = await basePrisma.auditLog.create({
          data: {
            tenantId: data.tenantId,
            userId: data.userId ?? null,
            action: data.action,
            entityName: data.entityName,
            entityId: data.entityId,
            oldValues: data.oldValues ?? undefined,
            newValues: data.newValues ?? undefined,
            ipAddress: data.ipAddress ?? null,
            userAgent: data.userAgent ?? null
          }
        });
        return record.id;
      } catch {
        return `fallback_audit_${Date.now()}`;
      }
    }
  }
}
