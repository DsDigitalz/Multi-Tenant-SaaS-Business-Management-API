import { createEmailWorker } from './queues/workers/email.worker';
import { createAuditWorker } from './queues/workers/audit.worker';
import { OrderTimeoutProcessor } from './queues/workers/order-timeout.worker';
import { env } from './config/env.config';

console.log('=================================================');
console.log('  Nexus Multi-Tenant Background Workers');
console.log(`  Environment: ${env.NODE_ENV}`);
console.log('  Active Queues: Email, Audit, Order Timeout');
console.log('=================================================');

// Initialize BullMQ workers
const emailWorker = createEmailWorker();
const auditWorker = createAuditWorker();

console.log('[Workers] BullMQ Email and Audit workers successfully registered.');

// Periodic order timeout check (every 5 minutes)
const TIMEOUT_INTERVAL_MS = 5 * 60 * 1000;
const timeoutTimer = setInterval(async () => {
  try {
    const result = await OrderTimeoutProcessor.cancelExpiredOrders(30);
    if (result.ordersCancelled > 0) {
      console.log(
        `[Worker:OrderTimeout] Cancelled ${result.ordersCancelled} expired orders, restocked ${result.itemsRestocked} items.`
      );
    }
  } catch (err: any) {
    console.error('[Worker:OrderTimeout] Error scanning expired orders:', err.message);
  }
}, TIMEOUT_INTERVAL_MS);

// Graceful worker termination
async function handleShutdown(signal: string) {
  console.log(`\nReceived ${signal}. Gracefully stopping background workers...`);
  clearInterval(timeoutTimer);

  try {
    await Promise.all([
      emailWorker.close(),
      auditWorker.close()
    ]);
    console.log('[Workers] All BullMQ workers closed cleanly.');
    process.exit(0);
  } catch (err: any) {
    console.error('[Workers] Error during worker shutdown:', err.message);
    process.exit(1);
  }
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
