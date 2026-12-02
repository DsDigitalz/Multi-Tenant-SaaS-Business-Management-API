import { createApp } from './app';
import { env } from './config/env.config';
import { disconnectPrisma } from './database/prisma.service';
import { closeQueues } from './queues/queue.registry';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`=================================================`);
  console.log(`  Nexus Multi-Tenant SaaS API`);
  console.log(`  Running on: http://localhost:${env.PORT}`);
  console.log(`  API Base:   http://localhost:${env.PORT}${env.API_PREFIX}`);
  console.log(`  Health:     http://localhost:${env.PORT}/health`);
  console.log(`  Swagger:    http://localhost:${env.PORT}/docs`);
  console.log(`  Mode:       ${env.NODE_ENV}`);
  console.log(`=================================================`);
});

// Graceful Shutdown
function handleShutdown(signal: string) {
  console.log(`\nReceived ${signal}. Gracefully terminating Nexus API...`);

  // Force exit after 10s if connections refuse to terminate
  const forceTimer = setTimeout(() => {
    console.error('Forcefully terminating process after timeout.');
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  server.close(async () => {
    console.log('HTTP server closed.');
    try {
      await Promise.all([closeQueues(), disconnectPrisma()]);
      console.log('Background queues and database pool disconnected cleanly.');
    } catch (err: any) {
      console.error('Error during resource cleanup:', err.message);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
