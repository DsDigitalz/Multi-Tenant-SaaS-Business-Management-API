import { Queue, QueueOptions } from 'bullmq';
import { redisConnectionConfig } from '../config/redis.config';

export const QueueNames = {
  EMAIL: 'email-queue',
  AUDIT: 'audit-queue',
  ORDER_TIMEOUT: 'order-timeout-queue'
} as const;

export type QueueName = (typeof QueueNames)[keyof typeof QueueNames];

const defaultQueueOptions: QueueOptions = {
  connection: redisConnectionConfig as any,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000
    },
    removeOnComplete: {
      count: 100,
      age: 24 * 3600 // 24 hours
    },
    removeOnFail: {
      count: 500,
      age: 7 * 24 * 3600 // 7 days
    }
  }
};

let emailQueueInstance: Queue | null = null;
let auditQueueInstance: Queue | null = null;
let orderTimeoutQueueInstance: Queue | null = null;

export function getEmailQueue(): Queue {
  if (!emailQueueInstance) {
    emailQueueInstance = new Queue(QueueNames.EMAIL, defaultQueueOptions);
    emailQueueInstance.on('error', (err) => {
      // Graceful error logging to avoid unhandled rejections if Redis is offline
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[BullMQ:EmailQueue] Warning:`, err.message);
      }
    });
  }
  return emailQueueInstance;
}

export function getAuditQueue(): Queue {
  if (!auditQueueInstance) {
    auditQueueInstance = new Queue(QueueNames.AUDIT, defaultQueueOptions);
    auditQueueInstance.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[BullMQ:AuditQueue] Warning:`, err.message);
      }
    });
  }
  return auditQueueInstance;
}

export function getOrderTimeoutQueue(): Queue {
  if (!orderTimeoutQueueInstance) {
    orderTimeoutQueueInstance = new Queue(QueueNames.ORDER_TIMEOUT, defaultQueueOptions);
    orderTimeoutQueueInstance.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[BullMQ:OrderTimeoutQueue] Warning:`, err.message);
      }
    });
  }
  return orderTimeoutQueueInstance;
}

/**
 * Closes all active queue connections during graceful shutdown.
 */
export async function closeQueues(): Promise<void> {
  const queues = [emailQueueInstance, auditQueueInstance, orderTimeoutQueueInstance].filter(Boolean);
  await Promise.all(queues.map((q) => q?.close()));
  emailQueueInstance = null;
  auditQueueInstance = null;
  orderTimeoutQueueInstance = null;
}
