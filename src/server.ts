import { createApp } from './app';
import { env } from './config/env.config';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`=================================================`);
  console.log(`  Nexus Multi-Tenant SaaS API`);
  console.log(`  Running on: http://localhost:${env.PORT}`);
  console.log(`  API Base:   http://localhost:${env.PORT}${env.API_PREFIX}`);
  console.log(`  Health:     http://localhost:${env.PORT}/health`);
  console.log(`  Mode:       ${env.NODE_ENV}`);
  console.log(`=================================================`);
});

// Graceful Shutdown
function handleShutdown(signal: string) {
  console.log(`\nReceived ${signal}. Gracefully terminating Nexus API...`);
  server.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });

  // Force exit after 10s if connections refuse to terminate
  setTimeout(() => {
    console.error('Forcefully terminating process after timeout.');
    process.exit(1);
  }, 10000);
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
