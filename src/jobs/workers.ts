// backend/src/jobs/workers.ts

/**
 * BullMQ Worker Management
 * Starts and manages all background workers
 */

import { Worker, WorkerOptions } from 'bullmq';
import { FastifyInstance } from 'fastify';
import { QUEUE_NAMES } from './queues.js';
import { createMediaWorker } from './handlers/media.handler.js';
import { createEmailWorker } from './handlers/email.handler.js';
import { createNotificationWorker } from './handlers/notification.handler.js';
import { createTrendingWorker } from './handlers/trending.handler.js';
import { createCleanupWorker } from './handlers/cleanup.handler.js';

// ==================== TYPES ====================

export interface WorkerContext {
  fastify: FastifyInstance;
  redisUrl: string;
}

// ==================== WORKER INSTANCES ====================

const workers: Worker[] = [];

// ==================== DEFAULT OPTIONS ====================

const defaultWorkerOptions: Partial<WorkerOptions> = {
  concurrency: 5,
  limiter: {
    max: 100,
    duration: 1000,
  },
  lockDuration: 30000,
  stalledInterval: 30000,
};

// ==================== INITIALIZATION ====================

/**
 * Start all background workers
 */
export async function startWorkers(context: WorkerContext): Promise<void> {
  const { fastify, redisUrl } = context;

  fastify.log.info('Starting background workers...');

  try {
    // Media processing worker
    const mediaWorker = createMediaWorker(redisUrl, {
      ...defaultWorkerOptions,
      concurrency: 3, // Lower concurrency for heavy tasks
    });
    workers.push(mediaWorker);
    fastify.log.info(`Worker started: ${QUEUE_NAMES.MEDIA}`);

    // Email worker
    const emailWorker = createEmailWorker(redisUrl, {
      ...defaultWorkerOptions,
      concurrency: 10,
    });
    workers.push(emailWorker);
    fastify.log.info(`Worker started: ${QUEUE_NAMES.EMAIL}`);

    // Notification worker
    const notificationWorker = createNotificationWorker(redisUrl, {
      ...defaultWorkerOptions,
      concurrency: 20, // High concurrency for fast push notifications
    });
    workers.push(notificationWorker);
    fastify.log.info(`Worker started: ${QUEUE_NAMES.NOTIFICATION}`);

    // Trending calculation worker
    const trendingWorker = createTrendingWorker(redisUrl, {
      ...defaultWorkerOptions,
      concurrency: 1, // Sequential processing
    });
    workers.push(trendingWorker);
    fastify.log.info(`Worker started: ${QUEUE_NAMES.TRENDING}`);

    // Cleanup worker
    const cleanupWorker = createCleanupWorker(redisUrl, {
      ...defaultWorkerOptions,
      concurrency: 1,
    });
    workers.push(cleanupWorker);
    fastify.log.info(`Worker started: ${QUEUE_NAMES.CLEANUP}`);

    // Setup event handlers for all workers
    setupWorkerEventHandlers(fastify);

    fastify.log.info(`All ${workers.length} workers started successfully`);
  } catch (error) {
    fastify.log.error({ error }, 'Failed to start workers');
    throw error;
  }
}

// ==================== EVENT HANDLERS ====================

/**
 * Setup common event handlers for all workers
 */
function setupWorkerEventHandlers(fastify: FastifyInstance): void {
  workers.forEach((worker) => {
    // Job completed
    worker.on('completed', (job) => {
      fastify.log.debug(
        { queue: worker.name, jobId: job.id, jobName: job.name },
        'Job completed'
      );
    });

    // Job failed
    worker.on('failed', (job, error) => {
      fastify.log.error(
        {
          queue: worker.name,
          jobId: job?.id,
          jobName: job?.name,
          error: error.message,
          attemptsMade: job?.attemptsMade,
        },
        'Job failed'
      );
    });

    // Worker error
    worker.on('error', (error) => {
      fastify.log.error(
        { queue: worker.name, error: error.message },
        'Worker error'
      );
    });

    // Stalled job
    worker.on('stalled', (jobId) => {
      fastify.log.warn(
        { queue: worker.name, jobId },
        'Job stalled'
      );
    });

    // Worker ready
    worker.on('ready', () => {
      fastify.log.debug({ queue: worker.name }, 'Worker ready');
    });

    // Worker closing
    worker.on('closing', () => {
      fastify.log.debug({ queue: worker.name }, 'Worker closing');
    });
  });
}

// ==================== SHUTDOWN ====================

/**
 * Gracefully stop all workers
 */
export async function stopWorkers(): Promise<void> {
  console.log('Stopping workers...');

  await Promise.all(
    workers.map(async (worker) => {
      try {
        await worker.close();
        console.log(`Worker stopped: ${worker.name}`);
      } catch (error) {
        console.error(`Error stopping worker ${worker.name}:`, error);
      }
    })
  );

  workers.length = 0;
  console.log('All workers stopped');
}

// ==================== STATUS ====================

/**
 * Get status of all workers
 */
export function getWorkersStatus(): Array<{
  name: string;
  running: boolean;
  paused: boolean;
}> {
  return workers.map((worker) => ({
    name: worker.name,
    running: worker.isRunning(),
    paused: worker.isPaused(),
  }));
}

/**
 * Pause a specific worker
 */
export async function pauseWorker(queueName: string): Promise<boolean> {
  const worker = workers.find((w) => w.name === queueName);
  if (worker) {
    await worker.pause();
    return true;
  }
  return false;
}

/**
 * Resume a specific worker
 */
export async function resumeWorker(queueName: string): Promise<boolean> {
  const worker = workers.find((w) => w.name === queueName);
  if (worker) {
    worker.resume();
    return true;
  }
  return false;
}

// ==================== HEALTH CHECK ====================

/**
 * Check if all workers are healthy
 */
export function areWorkersHealthy(): boolean {
  return workers.length > 0 && workers.every((worker) => worker.isRunning());
}
