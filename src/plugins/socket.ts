// backend/src/plugins/socket.ts

/**
 * Socket.IO Plugin
 * WebSocket server with Redis adapter for scaling
 */

import fp from 'fastify-plugin';
import { Server as SocketServer, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';
import { REDIS_KEYS, CACHE_TTL, RATE_LIMITS } from '../config/constants.js';

// ==================== TYPES ====================

export interface SocketUser {
  userId: string;
  deviceId?: string;
}

export interface AuthenticatedSocket extends Socket {
  user: SocketUser;
}

// ==================== PLUGIN ====================

async function socketPlugin(fastify: FastifyInstance): Promise<void> {
  // Create Socket.IO server
  const io = new SocketServer(fastify.server, {
    cors: {
      origin: env.CORS_ORIGINS === '*' ? true : env.CORS_ORIGINS.split(','),
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingInterval: 25000,
    pingTimeout: 20000,
    connectTimeout: 10000,
    maxHttpBufferSize: 1e6, // 1MB
  });

  // Setup Redis adapter for horizontal scaling
  const pubClient = fastify.redis.duplicate();
  const subClient = fastify.redis.duplicate();

  io.adapter(createAdapter(pubClient, subClient));

  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];

      if (!token) {
        return next(new Error('AUTH_REQUIRED'));
      }

      // Verify JWT
      const decoded = fastify.jwt.verify<SocketUser & { type: string }>(token);

      if (decoded.type !== 'access') {
        return next(new Error('AUTH_FAILED'));
      }

      // Check blacklist
      const blacklisted = await fastify.redis.get(
        `blacklist:user:${decoded.userId}`
      );
      if (blacklisted) {
        return next(new Error('AUTH_FAILED'));
      }

      // Attach user to socket
      (socket as AuthenticatedSocket).user = {
        userId: decoded.userId,
        deviceId: decoded.deviceId,
      };

      next();
    } catch (error) {
      next(new Error('AUTH_FAILED'));
    }
  });

  // Connection handler
  io.on('connection', async (socket: Socket) => {
    const authSocket = socket as AuthenticatedSocket;
    const { userId, deviceId } = authSocket.user;

    fastify.log.info({ userId, socketId: socket.id }, 'Socket connected');

    // Store socket mapping
    await fastify.redis.hset(`${REDIS_KEYS.ONLINE}:${userId}`, {
      socketId: socket.id,
      deviceId: deviceId || 'unknown',
      connectedAt: Date.now().toString(),
    });
    await fastify.redis.expire(
      `${REDIS_KEYS.ONLINE}:${userId}`,
      CACHE_TTL.ONLINE_STATUS
    );

    // Store reverse mapping
    await fastify.redis.set(`${REDIS_KEYS.SOCKET}:${socket.id}`, userId);

    // Join user's personal room
    socket.join(`user:${userId}`);

    // Emit online status to followers (implement as needed)
    // socket.broadcast.emit('presence:update', { userId, status: 'online' });

    // ==================== EVENT HANDLERS ====================

    // Join conversation room
    socket.on('conversation:join', async (conversationId: string) => {
      // Verify user is member of conversation (implement check)
      socket.join(`conversation:${conversationId}`);
      fastify.log.debug({ userId, conversationId }, 'Joined conversation');
    });

    // Leave conversation room
    socket.on('conversation:leave', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    // Typing indicator
    socket.on('typing:start', async (conversationId: string) => {
      // Rate limit check
      const rateLimitKey = `rate:ws:typing:${userId}`;
      const count = await fastify.redis.incr(rateLimitKey);
      if (count === 1) {
        await fastify.redis.expire(rateLimitKey, 60);
      }
      if (count > RATE_LIMITS.WS_TYPING.max) {
        return; // Silently ignore
      }

      // Set typing indicator
      await fastify.redis.setex(
        `${REDIS_KEYS.TYPING}:${conversationId}:${userId}`,
        3,
        '1'
      );

      // Broadcast to conversation
      socket.to(`conversation:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        isTyping: true,
      });
    });

    socket.on('typing:stop', async (conversationId: string) => {
      await fastify.redis.del(`${REDIS_KEYS.TYPING}:${conversationId}:${userId}`);

      socket.to(`conversation:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        isTyping: false,
      });
    });

    // Heartbeat for online status
    socket.on('heartbeat', async () => {
      await fastify.redis.expire(
        `${REDIS_KEYS.ONLINE}:${userId}`,
        CACHE_TTL.ONLINE_STATUS
      );
    });

    // Disconnect handler
    socket.on('disconnect', async (reason) => {
      fastify.log.info({ userId, socketId: socket.id, reason }, 'Socket disconnected');

      // Clean up Redis
      await fastify.redis.del(`${REDIS_KEYS.SOCKET}:${socket.id}`);

      // Check if user has other connections
      const onlineData = await fastify.redis.hgetall(`${REDIS_KEYS.ONLINE}:${userId}`);
      if (onlineData && onlineData.socketId === socket.id) {
        await fastify.redis.del(`${REDIS_KEYS.ONLINE}:${userId}`);

        // Emit offline status to followers (implement as needed)
        // socket.broadcast.emit('presence:update', { userId, status: 'offline' });
      }
    });

    // Error handler
    socket.on('error', (error) => {
      fastify.log.error({ error, userId, socketId: socket.id }, 'Socket error');
    });
  });

  // Decorate fastify instance
  fastify.decorate('io', io);

  // Cleanup on close
  fastify.addHook('onClose', async () => {
    io.close();
    await pubClient.quit();
    await subClient.quit();
    fastify.log.info('Socket.IO server closed');
  });

  fastify.log.info('Socket.IO plugin registered');
}

export const socketPluginExport = fp(socketPlugin, {
  name: 'socket',
  dependencies: ['redis', 'jwt'],
});

// Re-export with consistent naming
export { socketPluginExport as socketPlugin };

// ==================== TYPE AUGMENTATION ====================

declare module 'fastify' {
  interface FastifyInstance {
    io: SocketServer;
  }
}

// ==================== HELPER FUNCTIONS ====================

/**
 * Emit event to a specific user
 */
export function emitToUser(
  io: SocketServer,
  userId: string,
  event: string,
  data: unknown
): void {
  io.to(`user:${userId}`).emit(event, data);
}

/**
 * Emit event to a conversation
 */
export function emitToConversation(
  io: SocketServer,
  conversationId: string,
  event: string,
  data: unknown
): void {
  io.to(`conversation:${conversationId}`).emit(event, data);
}

/**
 * Check if user is online
 */
export async function isUserOnline(
  redis: import('ioredis').default,
  userId: string
): Promise<boolean> {
  const exists = await redis.exists(`${REDIS_KEYS.ONLINE}:${userId}`);
  return exists === 1;
}
