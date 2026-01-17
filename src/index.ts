// backend/src/index.ts

/**
 * Application Entry Point
 * Server startup and graceful shutdown
 */

import { buildApp } from './app.js';
import { env } from './config/env.js';
import { APP } from './config/constants.js';
import { startWorkers, stopWorkers } from './jobs/workers.js';
import { closeQueues } from './jobs/queues.js';

// ==================== MAIN ====================

async function main(): Promise<void> {
  console.log(`
╔═══════════════════════════════════════════════════════════════╗
║                                                               ║
║   ${APP.NAME} API v${APP.VERSION}                             ║
║   ${APP.DESCRIPTION}                                          ║
║                                                               ║
╚═══════════════════════════════════════════════════════════════╝
  `);

  // Build Fastify application
  const app = await buildApp();

  // Start background workers
  try {
    await startWorkers({ fastify: app, redisUrl: env.REDIS_URL });
    app.log.info('Background workers started');
  } catch (error) {
    app.log.error({ error }, 'Failed to start background workers');
    // Continue without workers in development
    if (env.NODE_ENV === 'production') {
      process.exit(1);
    }
  }

  // Start server
  try {
    const address = await app.listen({
      port: env.PORT,
      host: env.HOST,
    });

    app.log.info(`🚀 Server running at ${address}`);
    app.log.info(`📚 API available at ${address}/${env.API_VERSION}`);

    if (env.ENABLE_SWAGGER && env.NODE_ENV !== 'production') {
      app.log.info(`📖 Documentation available at ${address}/docs`);
    }
  } catch (error) {
    app.log.error({ error }, 'Failed to start server');
    process.exit(1);
  }

  // ==================== GRACEFUL SHUTDOWN ====================

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info(`Received ${signal}, starting graceful shutdown...`);

    // Set a timeout for shutdown
    const shutdownTimeout = setTimeout(() => {
      app.log.error('Shutdown timeout exceeded, forcing exit');
      process.exit(1);
    }, 30000); // 30 seconds

    try {
      // Stop accepting new connections
      app.log.info('Closing HTTP server...');
      await app.close();

      // Stop background workers
      app.log.info('Stopping background workers...');
      await stopWorkers();

      // Close job queues
      app.log.info('Closing job queues...');
      await closeQueues();

      clearTimeout(shutdownTimeout);
      app.log.info('Graceful shutdown completed');
      process.exit(0);
    } catch (error) {
      app.log.error({ error }, 'Error during shutdown');
      clearTimeout(shutdownTimeout);
      process.exit(1);
    }
  };

  // Handle shutdown signals
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGQUIT'];
  signals.forEach((signal) => {
    process.on(signal, () => shutdown(signal));
  });

  // Handle uncaught exceptions
  process.on('uncaughtException', (error) => {
    app.log.fatal({ error }, 'Uncaught exception');
    shutdown('uncaughtException');
  });

  // Handle unhandled promise rejections
  process.on('unhandledRejection', (reason, promise) => {
    app.log.fatal({ reason, promise }, 'Unhandled promise rejection');
    shutdown('unhandledRejection');
  });
}

// ==================== START ====================

main().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
