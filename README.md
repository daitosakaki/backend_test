# SuperApp API

Fastify + TypeScript backend for SuperApp - a social media platform with messaging, listings, and dating modules.

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: Fastify 4.x
- **Language**: TypeScript 5.x
- **Database**: MongoDB (Mongoose 8.x)
- **Cache**: Redis (ioredis)
- **Validation**: Zod

## Project Structure

```
src/
├── index.ts                          # Entry point
├── app.ts                            # Fastify app builder
│
├── config/
│   ├── index.ts                      # Config exporter
│   ├── env.ts                        # Environment variables (Zod)
│   └── constants.ts                  # App constants
│
├── plugins/                          # Fastify plugins (global)
│   ├── database.ts                   # MongoDB connection
│   ├── redis.ts                      # Redis connection
│   ├── jwt.ts                        # JWT authentication
│   ├── cors.ts                       # CORS configuration
│   ├── rate-limit.ts                 # Rate limiting
│   ├── multipart.ts                  # File upload
│   ├── swagger.ts                    # API documentation
│   ├── socket.ts                     # Socket.IO setup
│   └── error-handler.ts              # Global error handler
│
├── modules/                          # Feature modules
│   │
│   ├── auth/
│   │   ├── index.ts                  # Module plugin export
│   │   ├── auth.routes.ts            # Route handlers
│   │   ├── auth.service.ts           # Business logic
│   │   ├── auth.schema.ts            # Validation schemas
│   │   ├── auth.types.ts             # TypeScript types
│   │   ├── strategies/
│   │   │   ├── local.strategy.ts     # Email/password
│   │   │   ├── google.strategy.ts    # Google OAuth
│   │   │   └── apple.strategy.ts     # Apple OAuth
│   │   └── guards/
│   │       └── auth.guard.ts
│   │
│   ├── users/
│   │   ├── index.ts
│   │   ├── users.routes.ts
│   │   ├── users.service.ts
│   │   ├── users.schema.ts
│   │   ├── users.types.ts
│   │   ├── users.model.ts            # Mongoose model
│   │   ├── user-settings.model.ts
│   │   ├── user-keys.model.ts        # E2EE public keys
│   │   ├── sessions.model.ts
│   │   ├── follows.model.ts
│   │   └── blocks.model.ts
│   │
│   ├── social/
│   │   ├── index.ts                  # Social module aggregator
│   │   │
│   │   ├── posts/
│   │   │   ├── posts.routes.ts
│   │   │   ├── posts.service.ts
│   │   │   ├── posts.schema.ts
│   │   │   ├── posts.types.ts
│   │   │   └── posts.model.ts
│   │   │
│   │   ├── feed/
│   │   │   ├── feed.routes.ts
│   │   │   ├── feed.service.ts
│   │   │   └── feed.types.ts
│   │   │
│   │   ├── interactions/
│   │   │   ├── interactions.routes.ts
│   │   │   ├── interactions.service.ts
│   │   │   └── interactions.model.ts
│   │   │
│   │   ├── comments/
│   │   │   ├── comments.routes.ts
│   │   │   ├── comments.service.ts
│   │   │   └── comments.model.ts
│   │   │
│   │   ├── bookmarks/
│   │   │   ├── bookmarks.routes.ts
│   │   │   ├── bookmarks.service.ts
│   │   │   └── bookmarks.model.ts
│   │   │
│   │   ├── hashtags/
│   │   │   ├── hashtags.service.ts
│   │   │   └── hashtags.model.ts
│   │   │
│   │   └── trending/
│   │       ├── trending.routes.ts
│   │       ├── trending.service.ts
│   │       └── trends.model.ts
│   │
│   ├── messaging/
│   │   ├── index.ts
│   │   ├── messaging.gateway.ts      # Socket.IO handlers
│   │   ├── messaging.events.ts       # Socket event types
│   │   │
│   │   ├── conversations/
│   │   │   ├── conversations.routes.ts
│   │   │   ├── conversations.service.ts
│   │   │   └── conversations.model.ts
│   │   │
│   │   ├── messages/
│   │   │   ├── messages.service.ts
│   │   │   └── messages.model.ts
│   │   │
│   │   └── settings/
│   │       ├── messaging-settings.service.ts
│   │       └── messaging-settings.model.ts
│   │
│   ├── notifications/
│   │   ├── index.ts
│   │   ├── notifications.routes.ts
│   │   ├── notifications.service.ts
│   │   ├── notifications.model.ts
│   │   ├── notification-settings.model.ts
│   │   └── push.service.ts           # FCM integration
│   │
│   ├── media/
│   │   ├── index.ts
│   │   ├── media.routes.ts
│   │   ├── media.service.ts
│   │   ├── media.model.ts
│   │   ├── storage.service.ts        # GCS integration
│   │   └── processors/
│   │       ├── image.processor.ts
│   │       └── video.processor.ts
│   │
│   ├── admin/
│   │   ├── index.ts
│   │   ├── admin.routes.ts
│   │   ├── admin.middleware.ts
│   │   ├── admin-users.model.ts
│   │   ├── admin-logs.model.ts
│   │   ├── dashboard.service.ts
│   │   ├── moderation.service.ts
│   │   ├── feature-flags.service.ts
│   │   ├── feature-flags.model.ts
│   │   └── reports/
│   │       ├── reports.routes.ts
│   │       ├── reports.service.ts
│   │       └── reports.model.ts
│   │
│   ├── listings/                     # Faz 2
│   │   ├── index.ts
│   │   ├── listings.routes.ts
│   │   ├── listings.service.ts
│   │   ├── listings.schema.ts
│   │   ├── listings.types.ts
│   │   ├── listings.model.ts
│   │   │
│   │   ├── categories/
│   │   │   ├── categories.routes.ts
│   │   │   ├── categories.service.ts
│   │   │   └── categories.model.ts
│   │   │
│   │   ├── favorites/
│   │   │   ├── favorites.routes.ts
│   │   │   ├── favorites.service.ts
│   │   │   └── favorites.model.ts
│   │   │
│   │   ├── search/
│   │   │   ├── search.routes.ts
│   │   │   └── search.service.ts
│   │   │
│   │   └── settings/
│   │       ├── listing-settings.service.ts
│   │       └── listing-settings.model.ts
│   │
│   └── dating/                       # Faz 3
│       ├── index.ts
│       ├── dating.routes.ts
│       ├── dating.service.ts
│       ├── dating.schema.ts
│       ├── dating.types.ts
│       │
│       ├── profiles/
│       │   ├── profiles.routes.ts
│       │   ├── profiles.service.ts
│       │   └── dating-profiles.model.ts
│       │
│       ├── discover/
│       │   ├── discover.routes.ts
│       │   ├── discover.service.ts
│       │   └── discover.algorithm.ts
│       │
│       ├── swipes/
│       │   ├── swipes.service.ts
│       │   └── swipes.model.ts
│       │
│       └── matches/
│           ├── matches.routes.ts
│           ├── matches.service.ts
│           └── matches.model.ts
│
├── shared/
│   ├── models/                       # Shared Mongoose configs
│   │   ├── base.schema.ts            # Common schema options
│   │   └── plugins.ts                # Mongoose plugins
│   │
│   ├── middlewares/
│   │   ├── auth.middleware.ts        # JWT verification
│   │   ├── admin.middleware.ts       # Admin role check
│   │   └── validate.middleware.ts    # Zod validation
│   │
│   ├── utils/
│   │   ├── password.ts               # bcrypt helpers
│   │   ├── token.ts                  # Token generation
│   │   ├── pagination.ts             # Cursor pagination
│   │   ├── sanitize.ts               # Input sanitization
│   │   └── helpers.ts                # Misc utilities
│   │
│   ├── errors/
│   │   ├── app-error.ts              # Custom error class
│   │   └── error-codes.ts            # Error code constants
│   │
│   ├── types/
│   │   ├── fastify.d.ts              # Fastify augmentations
│   │   └── common.ts                 # Shared types
│   │
│   ├── events/
│   │   ├── emitter.ts                # EventEmitter setup
│   │   ├── types.ts                  # Event type definitions
│   │   └── handlers/                 # Event handlers
│   │       ├── index.ts
│   │       ├── notification.handler.ts
│   │       ├── cache.handler.ts
│   │       └── stats.handler.ts
│   │
│   └── cache/
│       └── cache.service.ts          # Redis cache wrapper
│
└── jobs/                             # Background jobs
    ├── queues.ts                     # Queue definitions
    ├── workers.ts                    # Worker starter
    └── handlers/
        ├── media.handler.ts
        ├── email.handler.ts
        ├── notification.handler.ts
        └── trending.handler.ts
```

## Getting Started

### Prerequisites

- Node.js 20+
- MongoDB
- Redis

### Installation

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your configuration
```

### Development

```bash
# Run with hot reload
npm run dev

# Or use Docker
docker-compose up -d
```

### Production

```bash
# Build
npm run build

# Start
npm start
```

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start with hot reload |
| `npm run build` | Build for production |
| `npm start` | Start production build |
| `npm run lint` | Check for linting issues |
| `npm run lint:fix` | Auto-fix linting issues |
| `npm run format` | Format code with Prettier |
| `npm run test` | Run tests |
| `npm run typecheck` | Check types without building |

## API Endpoints

### Health Checks

- `GET /health` - Basic health check
- `GET /health/ready` - Readiness check (includes dependencies)
- `GET /health/live` - Liveness check

### API Base

- `GET /v1/` - API info

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment (development/staging/production) | development |
| `PORT` | Server port | 3000 |
| `HOST` | Server host | 0.0.0.0 |
| `MONGODB_URI` | MongoDB connection string | - |
| `REDIS_URL` | Redis connection string | - |
| `JWT_SECRET` | JWT signing secret (min 32 chars) | - |
| `JWT_ACCESS_EXPIRES` | Access token expiry | 15m |
| `JWT_REFRESH_EXPIRES` | Refresh token expiry | 7d |
| `RATE_LIMIT_MAX` | Max requests per window | 100 |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window (ms) | 60000 |
| `LOG_LEVEL` | Logging level | info |

## License

MIT
