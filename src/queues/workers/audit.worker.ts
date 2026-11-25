import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { QueueNames } from '../queue.registry';
import { redisConnectionConfig } from '../../config/redis.config';
import { AuditJobData } from '../producers/audit.producer';

const prisma = new PrismaClient();

export function createAuditWorker(): Worker<AuditJobData> {
  const worker = new Worker<AuditJobData>(
    QueueNames.AUDIT,
    async (job: Job<AuditJobData>) => {
      const data = job.data;
      const record = await prisma.auditLog.create({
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
      return { auditLogId: record.id };
    },
    {
      connection: redisConnectionConfig as any,
      concurrency: 10
    }
  );

  worker.on('failed', (job: Job | undefined, err: Error) => {
    console.error(`[BullMQ:AuditWorker] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
