// backend/src/plugins/database.ts

/**
 * MongoDB Database Plugin
 * Mongoose connection with retry logic
 */

import fp from 'fastify-plugin';
import mongoose from 'mongoose';
import { FastifyInstance } from 'fastify';
import { env, isProd } from '../config/env.js';

// ==================== PLUGIN ====================

async function database(fastify: FastifyInstance): Promise<void> {
  const maxRetries = 5;
  const retryDelay = 5000;

  // Mongoose configuration
  mongoose.set('strictQuery', true);

  // Connection options
  const options: mongoose.ConnectOptions = {
    maxPoolSize: isProd ? 50 : 10,
    minPoolSize: isProd ? 10 : 2,
    socketTimeoutMS: 45000,
    serverSelectionTimeoutMS: 5000,
    heartbeatFrequencyMS: 10000,
  };

  // Retry logic
  let retries = 0;
  while (retries < maxRetries) {
    try {
      await mongoose.connect(env.MONGODB_URI, options);
      fastify.log.info('✅ MongoDB connected successfully');
      break;
    } catch (error) {
      retries++;
      fastify.log.error(
        { error, attempt: retries },
        `MongoDB connection failed, attempt ${retries}/${maxRetries}`
      );

      if (retries >= maxRetries) {
        throw new Error(`Failed to connect to MongoDB after ${maxRetries} attempts`);
      }

      await new Promise((resolve) => setTimeout(resolve, retryDelay));
    }
  }

  // Connection event handlers
  mongoose.connection.on('connected', () => {
    fastify.log.info('MongoDB connected');
  });

  mongoose.connection.on('disconnected', () => {
    fastify.log.warn('MongoDB disconnected');
  });

  mongoose.connection.on('error', (error) => {
    fastify.log.error({ error }, 'MongoDB error');
  });

  // Decorate fastify instance
  fastify.decorate('mongoose', mongoose);

  // Cleanup on close
  fastify.addHook('onClose', async () => {
    await mongoose.connection.close();
    fastify.log.info('MongoDB connection closed');
  });
}

export const databasePlugin = fp(database, {
  name: 'database',
});
