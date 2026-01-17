# Backend Yapısı (Fastify + TypeScript)

## Genel Bakış

| Property | Value |
|----------|-------|
| Framework | Fastify 4.x |
| Language | TypeScript 5.x |
| Runtime | Node.js 20+ |
| Module System | ESM (ES Modules) |
| Database | MongoDB (Mongoose 8.x) |
| Cache | Redis (ioredis) |
| Validation | Zod + JSON Schema |
| WebSocket | Socket.IO 4.x |
| Background Jobs | BullMQ |
| Testing | Vitest |

---

## Proje Yapısı

```
backend/
├── src/
│   ├── index.ts                          # Entry point
│   ├── app.ts                            # Fastify app builder
│   │
│   ├── config/
│   │   ├── index.ts                      # Config exporter
│   │   ├── env.ts                        # Environment variables (Zod)
│   │   └── constants.ts                  # App constants
│   │
│   ├── plugins/                          # Fastify plugins (global)
│   │   ├── database.ts                   # MongoDB connection
│   │   ├── redis.ts                      # Redis connection
│   │   ├── jwt.ts                        # JWT authentication
│   │   ├── cors.ts                       # CORS configuration
│   │   ├── rate-limit.ts                 # Rate limiting
│   │   ├── multipart.ts                  # File upload
│   │   ├── swagger.ts                    # API documentation
│   │   ├── socket.ts                     # Socket.IO setup
│   │   └── error-handler.ts              # Global error handler
│   │
│   ├── modules/                          # Feature modules
│   │   │
│   │   ├── auth/
│   │   │   ├── index.ts                  # Module plugin export
│   │   │   ├── auth.routes.ts            # Route handlers
│   │   │   ├── auth.service.ts           # Business logic
│   │   │   ├── auth.schema.ts            # Validation schemas
│   │   │   ├── auth.types.ts             # TypeScript types
│   │   │   ├── strategies/
│   │   │   │   ├── local.strategy.ts     # Email/password
│   │   │   │   ├── google.strategy.ts    # Google OAuth
│   │   │   │   └── apple.strategy.ts     # Apple OAuth
│   │   │   └── guards/
│   │   │       └── auth.guard.ts
│   │   │
│   │   ├── users/
│   │   │   ├── index.ts
│   │   │   ├── users.routes.ts
│   │   │   ├── users.service.ts
│   │   │   ├── users.schema.ts
│   │   │   ├── users.types.ts
│   │   │   ├── users.model.ts            # Mongoose model
│   │   │   ├── user-settings.model.ts
│   │   │   ├── user-keys.model.ts        # E2EE public keys
│   │   │   ├── sessions.model.ts
│   │   │   ├── follows.model.ts
│   │   │   └── blocks.model.ts
│   │   │
│   │   ├── social/
│   │   │   ├── index.ts                  # Social module aggregator
│   │   │   │
│   │   │   ├── posts/
│   │   │   │   ├── posts.routes.ts
│   │   │   │   ├── posts.service.ts
│   │   │   │   ├── posts.schema.ts
│   │   │   │   ├── posts.types.ts
│   │   │   │   └── posts.model.ts
│   │   │   │
│   │   │   ├── feed/
│   │   │   │   ├── feed.routes.ts
│   │   │   │   ├── feed.service.ts
│   │   │   │   └── feed.types.ts
│   │   │   │
│   │   │   ├── interactions/
│   │   │   │   ├── interactions.routes.ts
│   │   │   │   ├── interactions.service.ts
│   │   │   │   └── interactions.model.ts
│   │   │   │
│   │   │   ├── comments/
│   │   │   │   ├── comments.routes.ts
│   │   │   │   ├── comments.service.ts
│   │   │   │   └── comments.model.ts
│   │   │   │
│   │   │   ├── bookmarks/
│   │   │   │   ├── bookmarks.routes.ts
│   │   │   │   ├── bookmarks.service.ts
│   │   │   │   └── bookmarks.model.ts
│   │   │   │
│   │   │   ├── hashtags/
│   │   │   │   ├── hashtags.service.ts
│   │   │   │   └── hashtags.model.ts
│   │   │   │
│   │   │   └── trending/
│   │   │       ├── trending.routes.ts
│   │   │       ├── trending.service.ts
│   │   │       └── trends.model.ts
│   │   │
│   │   ├── messaging/
│   │   │   ├── index.ts
│   │   │   ├── messaging.gateway.ts      # Socket.IO handlers
│   │   │   ├── messaging.events.ts       # Socket event types
│   │   │   │
│   │   │   ├── conversations/
│   │   │   │   ├── conversations.routes.ts
│   │   │   │   ├── conversations.service.ts
│   │   │   │   └── conversations.model.ts
│   │   │   │
│   │   │   ├── messages/
│   │   │   │   ├── messages.service.ts
│   │   │   │   └── messages.model.ts
│   │   │   │
│   │   │   └── settings/
│   │   │       ├── messaging-settings.service.ts
│   │   │       └── messaging-settings.model.ts
│   │   │
│   │   ├── notifications/
│   │   │   ├── index.ts
│   │   │   ├── notifications.routes.ts
│   │   │   ├── notifications.service.ts
│   │   │   ├── notifications.model.ts
│   │   │   ├── notification-settings.model.ts
│   │   │   └── push.service.ts           # FCM integration
│   │   │
│   │   ├── media/
│   │   │   ├── index.ts
│   │   │   ├── media.routes.ts
│   │   │   ├── media.service.ts
│   │   │   ├── media.model.ts
│   │   │   ├── storage.service.ts        # GCS integration
│   │   │   └── processors/
│   │   │       ├── image.processor.ts
│   │   │       └── video.processor.ts
│   │   │
│   │   ├── admin/
│   │   │   ├── index.ts
│   │   │   ├── admin.routes.ts
│   │   │   ├── admin.middleware.ts
│   │   │   ├── admin-users.model.ts
│   │   │   ├── admin-logs.model.ts
│   │   │   ├── dashboard.service.ts
│   │   │   ├── moderation.service.ts
│   │   │   ├── feature-flags.service.ts
│   │   │   ├── feature-flags.model.ts
│   │   │   └── reports/
│   │   │       ├── reports.routes.ts
│   │   │       ├── reports.service.ts
│   │   │       └── reports.model.ts
│   │   │
│   │   ├── listings/                     # Faz 2
│   │   │   ├── index.ts
│   │   │   ├── listings.routes.ts
│   │   │   ├── listings.service.ts
│   │   │   ├── listings.schema.ts
│   │   │   ├── listings.types.ts
│   │   │   ├── listings.model.ts
│   │   │   │
│   │   │   ├── categories/
│   │   │   │   ├── categories.routes.ts
│   │   │   │   ├── categories.service.ts
│   │   │   │   └── categories.model.ts
│   │   │   │
│   │   │   ├── favorites/
│   │   │   │   ├── favorites.routes.ts
│   │   │   │   ├── favorites.service.ts
│   │   │   │   └── favorites.model.ts
│   │   │   │
│   │   │   ├── search/
│   │   │   │   ├── search.routes.ts
│   │   │   │   └── search.service.ts
│   │   │   │
│   │   │   └── settings/
│   │   │       ├── listing-settings.service.ts
│   │   │       └── listing-settings.model.ts
│   │   │
│   │   └── dating/                       # Faz 3
│   │       ├── index.ts
│   │       ├── dating.routes.ts
│   │       ├── dating.service.ts
│   │       ├── dating.schema.ts
│   │       ├── dating.types.ts
│   │       │
│   │       ├── profiles/
│   │       │   ├── profiles.routes.ts
│   │       │   ├── profiles.service.ts
│   │       │   └── dating-profiles.model.ts
│   │       │
│   │       ├── discover/
│   │       │   ├── discover.routes.ts
│   │       │   ├── discover.service.ts
│   │       │   └── discover.algorithm.ts
│   │       │
│   │       ├── swipes/
│   │       │   ├── swipes.service.ts
│   │       │   └── swipes.model.ts
│   │       │
│   │       └── matches/
│   │           ├── matches.routes.ts
│   │           ├── matches.service.ts
│   │           └── matches.model.ts
│   │
│   ├── shared/
│   │   ├── models/                       # Shared Mongoose configs
│   │   │   ├── base.schema.ts            # Common schema options
│   │   │   └── plugins.ts                # Mongoose plugins
│   │   │
│   │   ├── middlewares/
│   │   │   ├── auth.middleware.ts        # JWT verification
│   │   │   ├── admin.middleware.ts       # Admin role check
│   │   │   └── validate.middleware.ts    # Zod validation
│   │   │
│   │   ├── utils/
│   │   │   ├── password.ts               # bcrypt helpers
│   │   │   ├── token.ts                  # Token generation
│   │   │   ├── pagination.ts             # Cursor pagination
│   │   │   ├── sanitize.ts               # Input sanitization
│   │   │   └── helpers.ts                # Misc utilities
│   │   │
│   │   ├── errors/
│   │   │   ├── app-error.ts              # Custom error class
│   │   │   └── error-codes.ts            # Error code constants
│   │   │
│   │   ├── types/
│   │   │   ├── fastify.d.ts              # Fastify augmentations
│   │   │   └── common.ts                 # Shared types
│   │   │
│   │   ├── events/
│   │   │   ├── emitter.ts                # EventEmitter setup
│   │   │   ├── types.ts                  # Event type definitions
│   │   │   └── handlers/                 # Event handlers
│   │   │       ├── index.ts
│   │   │       ├── notification.handler.ts
│   │   │       ├── cache.handler.ts
│   │   │       └── stats.handler.ts
│   │   │
│   │   └── cache/
│   │       └── cache.service.ts          # Redis cache wrapper
│   │
│   └── jobs/                             # Background jobs
│       ├── queues.ts                     # Queue definitions
│       ├── workers.ts                    # Worker starter
│       └── handlers/
│           ├── media.handler.ts
│           ├── email.handler.ts
│           ├── notification.handler.ts
│           └── trending.handler.ts
│
├── test/
│   ├── setup.ts                          # Test setup
│   ├── helpers/
│   │   ├── db.ts                         # Test DB helpers
│   │   ├── auth.ts                       # Auth test helpers
│   │   └── factories/                    # Test data factories
│   │       ├── user.factory.ts
│   │       ├── post.factory.ts
│   │       └── message.factory.ts
│   └── modules/
│       ├── auth.test.ts
│       ├── users.test.ts
│       ├── posts.test.ts
│       ├── messaging.test.ts
│       ├── listings.test.ts
│       └── dating.test.ts
│
├── scripts/
│   ├── seed.ts                           # Database seeding
│   ├── migrate.ts                        # Data migrations
│   └── generate-keys.ts                  # Generate JWT keys
│
├── .env.example
├── .env
├── .gitignore
├── .eslintrc.cjs
├── .prettierrc
├── docker-compose.yml
├── Dockerfile
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

---

## Core Files

### package.json

```json
{
  "name": "superapp-api",
  "version": "1.0.0",
  "type": "module",
  "engines": {
    "node": ">=20.0.0"
  },
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "lint": "eslint src --ext .ts",
    "lint:fix": "eslint src --ext .ts --fix",
    "format": "prettier --write \"src/**/*.ts\"",
    "test": "vitest",
    "test:run": "vitest run",
    "test:coverage": "vitest --coverage",
    "seed": "tsx scripts/seed.ts",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "fastify": "^4.26.0",
    "@fastify/cors": "^9.0.1",
    "@fastify/helmet": "^11.1.1",
    "@fastify/jwt": "^8.0.0",
    "@fastify/multipart": "^8.1.0",
    "@fastify/rate-limit": "^9.1.0",
    "@fastify/swagger": "^8.14.0",
    "@fastify/swagger-ui": "^3.0.0",
    "@fastify/websocket": "^9.0.0",
    "fastify-plugin": "^4.5.1",

    "mongoose": "^8.1.0",
    "ioredis": "^5.3.2",

    "bcrypt": "^5.1.1",
    "zod": "^3.22.4",
    "nanoid": "^5.0.4",

    "bullmq": "^5.1.0",
    "eventemitter3": "^5.0.1",

    "socket.io": "^4.7.4",
    "@socket.io/redis-adapter": "^8.2.1",

    "sharp": "^0.33.2",

    "@google-cloud/storage": "^7.7.0",
    "firebase-admin": "^12.0.0",

    "dayjs": "^1.11.10",
    "lodash-es": "^4.17.21",
    "pino": "^8.18.0",
    "pino-pretty": "^10.3.1",
    "dotenv": "^16.4.1"
  },
  "devDependencies": {
    "typescript": "^5.3.3",
    "tsx": "^4.7.0",
    "@types/node": "^20.11.0",
    "@types/bcrypt": "^5.0.2",
    "@types/lodash-es": "^4.17.12",
    "vitest": "^1.2.0",
    "@vitest/coverage-v8": "^1.2.0",
    "eslint": "^8.56.0",
    "@typescript-eslint/eslint-plugin": "^6.19.0",
    "@typescript-eslint/parser": "^6.19.0",
    "prettier": "^3.2.4"
  }
}
```

---

### tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@config/*": ["src/config/*"],
      "@modules/*": ["src/modules/*"],
      "@shared/*": ["src/shared/*"],
      "@plugins/*": ["src/plugins/*"]
    }
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "test"]
}
```

---

### src/config/env.ts

```typescript
import { z } from 'zod';
import 'dotenv/config';

const envSchema = z.object({
  // App
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  API_VERSION: z.string().default('v1'),

  // Database
  MONGODB_URI: z.string().url(),
  REDIS_URL: z.string().url(),

  // JWT
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),

  // Google Cloud
  GCS_BUCKET: z.string(),
  GCS_PROJECT_ID: z.string(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),

  // Firebase
  FIREBASE_PROJECT_ID: z.string(),

  // OAuth
  GOOGLE_CLIENT_ID: z.string().optional(),
  APPLE_CLIENT_ID: z.string().optional(),

  // Rate Limit
  RATE_LIMIT_MAX: z.coerce.number().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),

  // CORS
  CORS_ORIGINS: z.string().default('*'),

  // Logging
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  process.exit(1);
}

export const env = parsed.data;

// Helpers
export const isProd = env.NODE_ENV === 'production';
export const isDev = env.NODE_ENV === 'development';
export const isStaging = env.NODE_ENV === 'staging';
```

---

### src/config/constants.ts

```typescript
export const APP = {
  NAME: 'SuperApp',
  VERSION: '1.0.0',
} as const;

export const LIMITS = {
  // Posts
  POST_TEXT_MAX: 2000,
  POST_MEDIA_MAX: 5,
  POLL_OPTIONS_MAX: 4,
  POLL_OPTION_TEXT_MAX: 100,

  // Comments
  COMMENT_TEXT_MAX: 500,
  COMMENT_DEPTH_MAX: 3,

  // Users
  USERNAME_MIN: 3,
  USERNAME_MAX: 20,
  DISPLAY_NAME_MAX: 50,
  BIO_MAX: 500,

  // Media
  IMAGE_MAX_SIZE: 10 * 1024 * 1024, // 10MB
  VIDEO_MAX_SIZE: 100 * 1024 * 1024, // 100MB
  AVATAR_MAX_SIZE: 5 * 1024 * 1024, // 5MB

  // Pagination
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
} as const;

export const CACHE_TTL = {
  USER: 5 * 60, // 5 min
  POST: 5 * 60, // 5 min
  FEED: 60, // 1 min
  TRENDING: 5 * 60, // 5 min
  FLAGS: 60, // 1 min
  FOLLOWING: 5 * 60, // 5 min
  ONLINE_STATUS: 60, // 1 min
} as const;

export const BCRYPT_ROUNDS = 12;
```

---

### src/index.ts

```typescript
import { buildApp } from './app.js';
import { env } from './config/env.js';
import { startWorkers } from './jobs/workers.js';

async function main() {
  const app = await buildApp();

  // Start background workers
  await startWorkers();

  // Start server
  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`🚀 Server running at http://${env.HOST}:${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }

  // Graceful shutdown
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
  signals.forEach((signal) => {
    process.on(signal, async () => {
      app.log.info(`Received ${signal}, shutting down gracefully...`);
      await app.close();
      process.exit(0);
    });
  });
}

main();
```

---

### src/app.ts

```typescript
import Fastify, { FastifyInstance } from 'fastify';
import { env, isProd } from './config/env.js';

// Plugins
import { databasePlugin } from './plugins/database.js';
import { redisPlugin } from './plugins/redis.js';
import { jwtPlugin } from './plugins/jwt.js';
import { corsPlugin } from './plugins/cors.js';
import { rateLimitPlugin } from './plugins/rate-limit.js';
import { errorHandlerPlugin } from './plugins/error-handler.js';
import { swaggerPlugin } from './plugins/swagger.js';
import { multipartPlugin } from './plugins/multipart.js';

// Modules
import { authModule } from './modules/auth/index.js';
import { usersModule } from './modules/users/index.js';
import { socialModule } from './modules/social/index.js';
import { messagingModule } from './modules/messaging/index.js';
import { notificationsModule } from './modules/notifications/index.js';
import { mediaModule } from './modules/media/index.js';
import { adminModule } from './modules/admin/index.js';

// Events
import { initEventHandlers } from './shared/events/handlers/index.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      transport: isProd
        ? undefined
        : {
            target: 'pino-pretty',
            options: { colorize: true },
          },
    },
    trustProxy: true,
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
  });

  // ==================== GLOBAL PLUGINS ====================

  // Error handler (must be first)
  await app.register(errorHandlerPlugin);

  // Security
  await app.register(corsPlugin);
  await app.register(import('@fastify/helmet'));
  await app.register(rateLimitPlugin);

  // Database connections
  await app.register(databasePlugin);
  await app.register(redisPlugin);

  // Authentication
  await app.register(jwtPlugin);

  // File uploads
  await app.register(multipartPlugin);

  // API documentation (non-prod only)
  if (!isProd) {
    await app.register(swaggerPlugin);
  }

  // ==================== EVENT HANDLERS ====================

  initEventHandlers(app);

  // ==================== HEALTH CHECKS ====================

  app.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  app.get('/health/ready', async () => {
    const mongoOk = app.mongoose.connection.readyState === 1;
    const redisOk = app.redis.status === 'ready';

    if (!mongoOk || !redisOk) {
      throw new Error('Dependencies not ready');
    }

    return { status: 'ready', mongo: mongoOk, redis: redisOk };
  });

  // ==================== API ROUTES ====================

  await app.register(
    async (api) => {
      // Auth (public)
      await api.register(authModule, { prefix: '/auth' });

      // Users
      await api.register(usersModule, { prefix: '/users' });

      // Social (posts, feed, interactions, comments)
      await api.register(socialModule);

      // Messaging
      await api.register(messagingModule, { prefix: '/conversations' });

      // Notifications
      await api.register(notificationsModule, { prefix: '/notifications' });

      // Media
      await api.register(mediaModule, { prefix: '/media' });

      // Admin
      await api.register(adminModule, { prefix: '/admin' });
    },
    { prefix: `/${env.API_VERSION}` }
  );

  return app;
}
```

---

## Module Pattern

Her modül bir Fastify plugin olarak export edilir:

### Modül Yapısı

```
modules/
└── example/
    ├── index.ts          # Plugin export
    ├── example.routes.ts # Route definitions
    ├── example.service.ts # Business logic
    ├── example.schema.ts # Validation (Zod + JSON Schema)
    ├── example.types.ts  # TypeScript types
    └── example.model.ts  # Mongoose model (if needed)
```

### index.ts (Plugin Export)

```typescript
// modules/users/index.ts
import { FastifyPluginAsync } from 'fastify';
import { usersRoutes } from './users.routes.js';

export const usersModule: FastifyPluginAsync = async (fastify) => {
  // Register routes
  await fastify.register(usersRoutes);

  // Module-specific decorators or hooks can go here
};
```

### Routes

```typescript
// modules/users/users.routes.ts
import { FastifyPluginAsync } from 'fastify';
import { UsersService } from './users.service.js';
import {
  getUserSchema,
  updateProfileSchema,
  UpdateProfileBody,
} from './users.schema.js';

export const usersRoutes: FastifyPluginAsync = async (fastify) => {
  const usersService = new UsersService(fastify);

  // GET /users/me
  fastify.get(
    '/me',
    {
      onRequest: [fastify.authenticate],
      schema: getUserSchema,
    },
    async (request) => {
      const user = await usersService.getProfile(request.user.userId);
      return { success: true, data: user };
    }
  );

  // PATCH /users/me
  fastify.patch<{ Body: UpdateProfileBody }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
      schema: updateProfileSchema,
    },
    async (request) => {
      const user = await usersService.updateProfile(
        request.user.userId,
        request.body
      );
      return { success: true, data: user };
    }
  );

  // GET /users/:id
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const user = await usersService.getPublicProfile(
        request.params.id,
        request.user.userId
      );
      return { success: true, data: user };
    }
  );

  // POST /users/:id/follow
  fastify.post<{ Params: { id: string } }>(
    '/:id/follow',
    {
      onRequest: [fastify.authenticate],
    },
    async (request) => {
      const result = await usersService.followUser(
        request.user.userId,
        request.params.id
      );
      return { success: true, data: result };
    }
  );
};
```

### Service

```typescript
// modules/users/users.service.ts
import { FastifyInstance } from 'fastify';
import { User } from './users.model.js';
import { Follow } from './follow.model.js';
import { AppError } from '../../shared/errors/app-error.js';
import { events } from '../../shared/events/emitter.js';
import { CacheService } from '../../shared/cache/cache.service.js';
import { CACHE_TTL } from '../../config/constants.js';

export class UsersService {
  private cache: CacheService;

  constructor(private fastify: FastifyInstance) {
    this.cache = new CacheService(fastify.redis);
  }

  async getProfile(userId: string) {
    // Check cache
    const cached = await this.cache.get(`user:${userId}`);
    if (cached) return cached;

    const user = await User.findById(userId);
    if (!user) {
      throw AppError.notFound('User');
    }

    const profile = this.toPublicProfile(user);

    // Cache
    await this.cache.set(`user:${userId}`, profile, CACHE_TTL.USER);

    return profile;
  }

  async getPublicProfile(targetId: string, viewerId: string) {
    const user = await User.findById(targetId);
    if (!user) {
      throw AppError.notFound('User');
    }

    // Check relationship
    const [isFollowing, isFollowedBy, isBlocked] = await Promise.all([
      Follow.exists({ followerId: viewerId, followingId: targetId, status: 'active' }),
      Follow.exists({ followerId: targetId, followingId: viewerId, status: 'active' }),
      this.isBlocked(viewerId, targetId),
    ]);

    return {
      ...this.toPublicProfile(user),
      isFollowing: !!isFollowing,
      isFollowedBy: !!isFollowedBy,
      isBlocked,
    };
  }

  async updateProfile(userId: string, data: UpdateProfileDto) {
    const user = await User.findByIdAndUpdate(
      userId,
      { $set: data },
      { new: true, runValidators: true }
    );

    if (!user) {
      throw AppError.notFound('User');
    }

    // Emit event for cache invalidation
    events.emit('user.updated', { userId });

    return this.toPublicProfile(user);
  }

  async followUser(followerId: string, followingId: string) {
    if (followerId === followingId) {
      throw AppError.badRequest('Cannot follow yourself');
    }

    const targetUser = await User.findById(followingId);
    if (!targetUser) {
      throw AppError.notFound('User');
    }

    // Check if already following
    const existing = await Follow.findOne({ followerId, followingId });
    if (existing) {
      throw AppError.conflict('Already following this user');
    }

    // Check if blocked
    if (await this.isBlocked(followerId, followingId)) {
      throw AppError.forbidden('Cannot follow this user');
    }

    // Create follow
    const status = targetUser.isPrivate ? 'pending' : 'active';
    await Follow.create({ followerId, followingId, status });

    // Update stats (only if active)
    if (status === 'active') {
      await Promise.all([
        User.updateOne({ _id: followerId }, { $inc: { 'stats.followingCount': 1 } }),
        User.updateOne({ _id: followingId }, { $inc: { 'stats.followersCount': 1 } }),
      ]);

      // Emit event
      events.emit('user.followed', { followerId, followingId });
    }

    return { status };
  }

  // Private helpers
  private toPublicProfile(user: UserDocument) {
    return {
      id: user._id.toString(),
      username: user.username,
      displayName: user.displayName,
      avatar: user.avatar,
      coverImage: user.coverImage,
      bio: user.bio,
      website: user.website,
      isPrivate: user.isPrivate,
      isVerified: user.isVerified,
      stats: user.stats,
      createdAt: user.createdAt,
    };
  }

  private async isBlocked(userId: string, targetId: string): Promise<boolean> {
    // Check both directions
    const block = await Block.findOne({
      $or: [
        { blockerId: userId, blockedId: targetId },
        { blockerId: targetId, blockedId: userId },
      ],
    });
    return !!block;
  }
}
```

### Schema (Validation)

```typescript
// modules/users/users.schema.ts
import { z } from 'zod';
import { LIMITS } from '../../config/constants.js';

// ==================== ZOD SCHEMAS ====================

export const updateProfileBodySchema = z.object({
  displayName: z.string().max(LIMITS.DISPLAY_NAME_MAX).optional(),
  bio: z.string().max(LIMITS.BIO_MAX).optional(),
  website: z.string().url().optional().nullable(),
  avatar: z.string().url().optional(),
  coverImage: z.string().url().optional(),
  isPrivate: z.boolean().optional(),
});

// ==================== TYPES ====================

export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;

// ==================== FASTIFY SCHEMAS (JSON Schema) ====================

export const getUserSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: { $ref: 'user#' },
      },
    },
  },
};

export const updateProfileSchema = {
  body: {
    type: 'object',
    properties: {
      displayName: { type: 'string', maxLength: LIMITS.DISPLAY_NAME_MAX },
      bio: { type: 'string', maxLength: LIMITS.BIO_MAX },
      website: { type: 'string', format: 'uri', nullable: true },
      avatar: { type: 'string', format: 'uri' },
      coverImage: { type: 'string', format: 'uri' },
      isPrivate: { type: 'boolean' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: { $ref: 'user#' },
      },
    },
  },
};
```

### Model (Mongoose)

```typescript
// modules/users/users.model.ts
import mongoose, { Document, Schema } from 'mongoose';

export interface UserDocument extends Document {
  username: string;
  email: string;
  passwordHash: string;
  displayName: string;
  avatar?: string;
  coverImage?: string;
  bio?: string;
  website?: string;
  isPrivate: boolean;
  isVerified: boolean;
  stats: {
    postsCount: number;
    followersCount: number;
    followingCount: number;
  };
  status: 'active' | 'suspended' | 'banned' | 'deleted';
  lastSeenAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 20,
      match: /^[a-z0-9_]+$/,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    avatar: String,
    coverImage: String,
    bio: { type: String, maxlength: 500 },
    website: String,
    isPrivate: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: false },
    stats: {
      postsCount: { type: Number, default: 0 },
      followersCount: { type: Number, default: 0 },
      followingCount: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'banned', 'deleted'],
      default: 'active',
    },
    lastSeenAt: Date,
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

// Indexes
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ status: 1, createdAt: -1 });
userSchema.index({ displayName: 'text', username: 'text' });

export const User = mongoose.model<UserDocument>('User', userSchema);
```

---

## Shared Utilities

### AppError

```typescript
// shared/errors/app-error.ts
export class AppError extends Error {
  public readonly isOperational = true;

  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    Error.captureStackTrace(this, this.constructor);
  }

  // Factory methods
  static badRequest(message: string, code = 'BAD_REQUEST', details?: unknown) {
    return new AppError(400, code, message, details);
  }

  static unauthorized(message = 'Unauthorized', code = 'UNAUTHORIZED') {
    return new AppError(401, code, message);
  }

  static forbidden(message = 'Forbidden', code = 'FORBIDDEN') {
    return new AppError(403, code, message);
  }

  static notFound(resource = 'Resource', code = 'NOT_FOUND') {
    return new AppError(404, code, `${resource} not found`);
  }

  static conflict(message: string, code = 'CONFLICT') {
    return new AppError(409, code, message);
  }

  static tooMany(message = 'Too many requests', code = 'RATE_LIMITED') {
    return new AppError(429, code, message);
  }

  static internal(message = 'Internal server error', code = 'INTERNAL_ERROR') {
    return new AppError(500, code, message);
  }
}
```

### Event Emitter

```typescript
// shared/events/emitter.ts
import EventEmitter from 'eventemitter3';

export const events = new EventEmitter();

// shared/events/types.ts
export interface AppEvents {
  // User events
  'user.created': { userId: string };
  'user.updated': { userId: string };
  'user.followed': { followerId: string; followingId: string };
  'user.unfollowed': { followerId: string; followingId: string };
  'user.blocked': { blockerId: string; blockedId: string };

  // Post events
  'post.created': { post: Post; authorId: string };
  'post.updated': { postId: string };
  'post.deleted': { postId: string; authorId: string };
  'post.liked': { postId: string; userId: string; authorId: string };
  'post.commented': { postId: string; commentId: string; userId: string; authorId: string };

  // Message events
  'message.sent': { message: Message; conversationId: string; recipientId: string };

  // Media events
  'media.processed': { mediaId: string; status: 'ready' | 'failed' };
}
```

### Cache Service

```typescript
// shared/cache/cache.service.ts
import { Redis } from 'ioredis';

export class CacheService {
  constructor(private redis: Redis) {}

  async get<T>(key: string): Promise<T | null> {
    const data = await this.redis.get(key);
    if (!data) return null;
    try {
      return JSON.parse(data) as T;
    } catch {
      return data as T;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const data = typeof value === 'string' ? value : JSON.stringify(value);
    await this.redis.setex(key, ttlSeconds, data);
  }

  async del(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async delPattern(pattern: string): Promise<void> {
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.redis.exists(key);
    return result === 1;
  }

  async incr(key: string): Promise<number> {
    return this.redis.incr(key);
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    await this.redis.expire(key, ttlSeconds);
  }
}
```

### Pagination Helper

```typescript
// shared/utils/pagination.ts
import { LIMITS } from '../../config/constants.js';

export interface PaginationParams {
  cursor?: string;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
  };
}

export function parsePaginationParams(query: Record<string, unknown>): PaginationParams {
  return {
    cursor: query.cursor as string | undefined,
    limit: Math.min(
      Number(query.limit) || LIMITS.DEFAULT_PAGE_SIZE,
      LIMITS.MAX_PAGE_SIZE
    ),
  };
}

export function encodeCursor(data: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(data)).toString('base64url');
}

export function decodeCursor<T>(cursor: string): T | null {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'));
  } catch {
    return null;
  }
}

export function createPaginatedResult<T extends { _id: unknown; createdAt: Date }>(
  items: T[],
  limit: number
): PaginatedResult<T> {
  const hasMore = items.length > limit;
  const data = hasMore ? items.slice(0, limit) : items;

  const lastItem = data[data.length - 1];
  const nextCursor = hasMore && lastItem
    ? encodeCursor({ id: lastItem._id, createdAt: lastItem.createdAt })
    : null;

  return {
    data,
    pagination: { hasMore, nextCursor },
  };
}
```

---

## Type Augmentations

```typescript
// shared/types/fastify.d.ts
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';

declare module 'fastify' {
  interface FastifyInstance {
    mongoose: typeof mongoose;
    redis: Redis;
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    authenticateAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      userId: string;
      deviceId?: string;
      type?: 'access' | 'refresh';
    };
    user: {
      userId: string;
      deviceId?: string;
      type?: 'access' | 'refresh';
    };
  }
}
```

---

## Docker & Development

### docker-compose.yml

```yaml
version: '3.8'

services:
  api:
    build:
      context: .
      target: development
    ports:
      - '3000:3000'
    environment:
      - NODE_ENV=development
      - MONGODB_URI=mongodb://mongo:27017/superapp
      - REDIS_URL=redis://redis:6379
    depends_on:
      - mongo
      - redis
    volumes:
      - ./src:/app/src:ro
      - ./package.json:/app/package.json:ro
    command: npm run dev

  mongo:
    image: mongo:7
    ports:
      - '27017:27017'
    volumes:
      - mongo_data:/data/db
    command: mongod --quiet --logpath /dev/null

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'
    volumes:
      - redis_data:/data

  # Optional: Redis GUI
  redis-commander:
    image: rediscommander/redis-commander:latest
    ports:
      - '8081:8081'
    environment:
      - REDIS_HOSTS=local:redis:6379
    depends_on:
      - redis

  # Optional: Mongo GUI
  mongo-express:
    image: mongo-express:latest
    ports:
      - '8082:8081'
    environment:
      - ME_CONFIG_MONGODB_URL=mongodb://mongo:27017/
    depends_on:
      - mongo

volumes:
  mongo_data:
  redis_data:
```

### Dockerfile

```dockerfile
# Development stage
FROM node:20-alpine AS development
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
CMD ["npm", "run", "dev"]

# Build stage
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Production stage
FROM node:20-alpine AS production
WORKDIR /app

# Add non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

USER nodejs

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "dist/index.js"]
```

---

## Testing

### vitest.config.ts

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules', 'dist', 'test'],
    },
  },
});
```

### test/setup.ts

```typescript
import { beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});
```

### Example Test

```typescript
// test/modules/auth.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { buildApp } from '../../src/app.js';
import { FastifyInstance } from 'fastify';

describe('Auth Module', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  describe('POST /v1/auth/register', () => {
    it('should register a new user', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/register',
        payload: {
          email: 'test@example.com',
          password: 'SecurePass123!',
          username: 'testuser',
          displayName: 'Test User',
        },
      });

      expect(response.statusCode).toBe(201);
      
      const body = response.json();
      expect(body.success).toBe(true);
      expect(body.data.user.email).toBe('test@example.com');
      expect(body.data.accessToken).toBeDefined();
      expect(body.data.refreshToken).toBeDefined();
    });

    it('should reject duplicate email', async () => {
      // First registration
      await app.inject({
        method: 'POST',
        url: '/v1/auth/register',
        payload: {
          email: 'duplicate@example.com',
          password: 'SecurePass123!',
          username: 'user1',
          displayName: 'User 1',
        },
      });

      // Second registration with same email
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/register',
        payload: {
          email: 'duplicate@example.com',
          password: 'SecurePass123!',
          username: 'user2',
          displayName: 'User 2',
        },
      });

      expect(response.statusCode).toBe(409);
      expect(response.json().error.code).toBe('EMAIL_TAKEN');
    });
  });

  describe('POST /v1/auth/login', () => {
    it('should login with valid credentials', async () => {
      // Register first
      await app.inject({
        method: 'POST',
        url: '/v1/auth/register',
        payload: {
          email: 'login@example.com',
          password: 'SecurePass123!',
          username: 'loginuser',
          displayName: 'Login User',
        },
      });

      // Login
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        payload: {
          email: 'login@example.com',
          password: 'SecurePass123!',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().data.accessToken).toBeDefined();
    });

    it('should reject invalid password', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        payload: {
          email: 'login@example.com',
          password: 'WrongPassword!',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe('INVALID_CREDENTIALS');
    });
  });
});
```

---

## Commands Cheatsheet

```bash
# Development
npm run dev              # Start with hot reload
npm run build            # Build for production
npm start                # Start production build
npm run typecheck        # Check types without building

# Testing
npm test                 # Run tests in watch mode
npm run test:run         # Run tests once
npm run test:coverage    # Run with coverage

# Linting
npm run lint             # Check for issues
npm run lint:fix         # Auto-fix issues
npm run format           # Format with Prettier

# Docker
docker-compose up -d     # Start all services
docker-compose down      # Stop all services
docker-compose logs -f   # Follow logs

# Database
npm run seed             # Seed database
```
