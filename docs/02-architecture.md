# Sistem Mimarisi

## Genel Bakış

**Yaklaşım:** Modüler Monolith

Tek bir deployable unit içinde, birbirinden bağımsız çalışabilen modüller. Microservice karmaşıklığı olmadan, modüler yapının avantajları.

```
                                 ┌──────────────────┐
                                 │   Flutter Apps   │
                                 │ iOS/Android/Web  │
                                 └────────┬─────────┘
                                          │
                                          │ HTTPS / WSS
                                          ▼
                          ┌───────────────────────────────┐
                          │      Cloud Load Balancer      │
                          │   (SSL Termination, Health)   │
                          └───────────────┬───────────────┘
                                          │
                                          ▼
                    ┌─────────────────────────────────────────┐
                    │                                         │
                    │         SUPERAPP API (Fastify)          │
                    │         Single Cloud Run Instance       │
                    │                                         │
                    │  ┌─────────────────────────────────┐   │
                    │  │            MODULES              │   │
                    │  │                                 │   │
                    │  │  ┌─────┐ ┌─────┐ ┌─────────┐  │   │
                    │  │  │Auth │ │Users│ │ Social  │  │   │
                    │  │  └─────┘ └─────┘ └─────────┘  │   │
                    │  │                                 │   │
                    │  │  ┌─────────┐ ┌─────┐ ┌─────┐  │   │
                    │  │  │Messaging│ │Media│ │Notif│  │   │
                    │  │  └─────────┘ └─────┘ └─────┘  │   │
                    │  │                                 │   │
                    │  │  ┌─────┐ ┌────────┐ ┌──────┐  │   │
                    │  │  │Admin│ │Listings│ │Dating│  │   │
                    │  │  └─────┘ └────────┘ └──────┘  │   │
                    │  │           (Faz 2)    (Faz 3)   │   │
                    │  └─────────────────────────────────┘   │
                    │                                         │
                    │  ┌─────────────────────────────────┐   │
                    │  │         SHARED SERVICES         │   │
                    │  │  EventEmitter │ BullMQ │ Cache  │   │
                    │  └─────────────────────────────────┘   │
                    │                                         │
                    └──────────────────┬──────────────────────┘
                                       │
           ┌───────────────────────────┼───────────────────────┐
           │                           │                       │
           ▼                           ▼                       ▼
    ┌─────────────┐            ┌─────────────┐          ┌─────────────┐
    │   MongoDB   │            │    Redis    │          │ GCS Bucket  │
    │    Atlas    │            │ Memorystore │          │   (Media)   │
    │             │            │             │          │             │
    │ • Users     │            │ • Cache     │          │ • Images    │
    │ • Posts     │            │ • Sessions  │          │ • Videos    │
    │ • Messages  │            │ • Queues    │          │ • Files     │
    │ • etc.      │            │ • Pub/Sub   │          │             │
    └─────────────┘            └─────────────┘          └─────────────┘
```

---

## Neden Modüler Monolith?

### Microservice vs Monolith vs Modüler Monolith

| Kriter | Microservice | Monolith | Modüler Monolith |
|--------|--------------|----------|------------------|
| Deployment | 12+ ayrı | 1 | 1 |
| Complexity | Yüksek | Düşük | Orta |
| Debug | Zor (distributed) | Kolay | Kolay |
| Latency | Network hop | Yok | Yok |
| Scaling | Granüler | Tümü | Tümü (yeterli) |
| Team size | 3+ dev/servis | Any | Any |
| Refactoring | Zor | Zor | Kolay |
| Microservice'e geçiş | - | Zor | Kolay |

### Bu Proje İçin

- **Solo developer** → Microservice overhead gereksiz
- **MVP hedefi** → Hızlı geliştirme öncelik
- **100 DAU hedefi** → Tek instance yeterli
- **Gelecek esnekliği** → Modüller kolayca ayrılabilir

---

## GCP Servisleri

| Servis | Kullanım | Maliyet (MVP) |
|--------|----------|---------------|
| Cloud Run | API hosting (tek instance) | $30-50/ay |
| Cloud Load Balancer | SSL, health check | $20/ay |
| Memorystore (Redis) | Cache, sessions, queues | $35/ay |
| Cloud Storage | Media files | $5-10/ay |
| Cloud CDN | Static content delivery | $10/ay |
| Cloud Build | CI/CD | $0 (free tier) |
| Artifact Registry | Docker images | $5/ay |
| Secret Manager | API keys, credentials | $0 (free tier) |
| Cloud Scheduler | Cron jobs | $0 (free tier) |

**MongoDB Atlas**: $57/ay (M10 cluster)

**Toplam MVP**: ~$120-150/ay

> **Not:** Microservice yaklaşımına göre ~$30-50/ay tasarruf

---

## Modül Yapısı

### Modül Listesi

| Modül | Prefix | Sorumluluk | Faz |
|-------|--------|------------|-----|
| auth | `/auth` | Register, login, JWT, OAuth, 2FA | MVP |
| users | `/users` | Profile, settings, follow, block | MVP |
| social | `/posts`, `/feed` | Posts, feed, interactions, comments | MVP |
| messaging | `/conversations` | WebSocket, DM, E2EE | MVP |
| notifications | `/notifications` | FCM push, in-app | MVP |
| media | `/media` | Upload, resize, CDN | MVP |
| admin | `/admin` | Dashboard, moderation, flags | MVP |
| listings | `/listings` | İlanlar, kategoriler, arama | Faz 2 |
| dating | `/dating` | Profil, discover, match | Faz 3 |

---

### Modül Detayları

#### Auth Modülü
```
Sorumluluk:
• User registration (email/password)
• Login/logout
• JWT token generation (access + refresh)
• Refresh token rotation
• OAuth (Google, Apple)
• Password reset
• Email verification
• 2FA (TOTP) - Faz 2

Bağımlılıklar:
• MongoDB (users, sessions)
• Redis (token blacklist)
• Users modülü (user creation)
```

#### Users Modülü
```
Sorumluluk:
• Profile CRUD
• User settings (privacy, notifications)
• Follow/unfollow
• Block/unblock/mute
• User search
• Public key management (E2EE)

Bağımlılıklar:
• MongoDB (users, user_settings, user_keys, follows)
• Redis (user cache, following list)
• Events (user.followed, user.blocked)
```

#### Social Modülü
```
Alt-modüller: posts, feed, interactions, comments

Posts:
• Post CRUD (text, image, video, poll)
• Poll creation & voting
• Hashtag/mention extraction
• Visibility control

Feed:
• Home feed (following timeline)
• Explore feed (algorithmic)
• User timeline
• Hashtag feed
• Trending

Interactions:
• Like/unlike
• Dislike
• Repost/quote
• Bookmark

Comments:
• Comment CRUD (threaded)
• Comment likes

Bağımlılıklar:
• MongoDB (posts, interactions, comments, bookmarks, hashtags)
• Redis (feed cache, trending)
• Events (post.created, post.liked, etc.)
• Users modülü (author info)
• Media modülü (media validation)
```

#### Messaging Modülü
```
Sorumluluk:
• WebSocket connection (Socket.IO)
• Real-time message delivery
• Conversation management
• Typing indicator
• Online status
• Read/delivered receipts
• E2EE message transport

Bağımlılıklar:
• MongoDB (conversations, messages)
• Redis (online status, typing, Socket.IO adapter)
• Users modülü (public keys)
• Notifications modülü (offline push)
```

#### Notifications Modülü
```
Sorumluluk:
• Push notifications (FCM)
• In-app notifications
• Notification preferences
• Batch/digest notifications

Bağımlılıklar:
• MongoDB (notifications, notification_settings)
• Redis (notification queue)
• Firebase Admin SDK
• Events (subscriber: tüm modüllerden)
```

#### Media Modülü
```
Sorumluluk:
• File upload (multipart)
• Image resize & compress (Sharp)
• Video processing (FFmpeg) - via BullMQ
• Thumbnail generation
• Blurhash generation
• GCS upload & CDN URL

Bağımlılıklar:
• GCS (file storage)
• Redis (BullMQ jobs)
• Sharp, FFmpeg
```

#### Admin Modülü
```
Sorumluluk:
• Admin authentication (separate)
• Dashboard statistics
• User management (view, ban, suspend)
• Content moderation
• Report handling
• Feature flag management

Bağımlılıklar:
• MongoDB (tüm collections read, admin_users, admin_logs, reports, feature_flags write)
• Redis (stats cache, flags cache)
```

---

## Modüller Arası İletişim

### 1. Direct Import (Sync)

Aynı process içinde, doğrudan function call.

```typescript
// social/posts/posts.service.ts
import { UsersService } from '../../users/users.service.js';

export class PostsService {
  constructor(private usersService: UsersService) {}

  async getPostWithAuthor(postId: string) {
    const post = await Post.findById(postId);
    const author = await this.usersService.getPublicProfile(post.authorId);
    return { ...post.toJSON(), author };
  }
}
```

**Kullanım:** Response'a dahil edilecek veri gerektiğinde

---

### 2. Event Emitter (Async, In-Process)

Fire-and-forget, loose coupling.

```typescript
// shared/events/emitter.ts
import EventEmitter from 'eventemitter3';

export const events = new EventEmitter();

// Event types
export type AppEvents = {
  'post.created': { post: Post };
  'post.liked': { postId: string; userId: string };
  'user.followed': { followerId: string; followingId: string };
  'message.sent': { message: Message; recipientId: string };
};
```

```typescript
// social/posts/posts.service.ts
import { events } from '../../shared/events/emitter.js';

async createPost(dto: CreatePostDto, userId: string) {
  const post = await Post.create({ ...dto, authorId: userId });
  
  // Fire and forget - diğer modüller dinler
  events.emit('post.created', { post });
  
  return post;
}
```

```typescript
// notifications/notifications.service.ts
import { events } from '../../shared/events/emitter.js';

// Constructor'da listener'ları kur
constructor() {
  events.on('post.created', this.handlePostCreated.bind(this));
  events.on('user.followed', this.handleUserFollowed.bind(this));
}

async handlePostCreated({ post }: { post: Post }) {
  // Mention'ları bilgilendir
  for (const userId of post.mentions) {
    await this.createNotification({
      userId,
      type: 'mention',
      targetId: post.id,
      actorId: post.authorId,
    });
  }
}
```

**Kullanım:** Side effects (bildirim, cache invalidation, stats update)

---

### 3. BullMQ (Async, Persistent)

Ağır işler, retry gerekli, güvenilir delivery.

```typescript
// jobs/queues.ts
import { Queue, Worker } from 'bullmq';
import { redis } from '../plugins/redis.js';

export const mediaQueue = new Queue('media', { connection: redis });
export const emailQueue = new Queue('email', { connection: redis });
export const notificationQueue = new Queue('notification', { connection: redis });
```

```typescript
// media/media.service.ts
import { mediaQueue } from '../../jobs/queues.js';

async uploadVideo(file: MultipartFile, userId: string) {
  // 1. Raw dosyayı GCS'e yükle
  const rawUrl = await this.uploadToGCS(file);
  
  // 2. DB'ye pending olarak kaydet
  const media = await Media.create({
    userId,
    type: 'video',
    status: 'processing',
    rawUrl,
  });
  
  // 3. Background job'a gönder
  await mediaQueue.add('transcode', {
    mediaId: media.id,
    rawUrl,
  }, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
  });
  
  return media;
}
```

```typescript
// jobs/workers/media.worker.ts
import { Worker } from 'bullmq';
import { redis } from '../../plugins/redis.js';

const mediaWorker = new Worker('media', async (job) => {
  switch (job.name) {
    case 'transcode':
      await transcodeVideo(job.data);
      break;
    case 'resize':
      await resizeImage(job.data);
      break;
  }
}, { connection: redis });

async function transcodeVideo({ mediaId, rawUrl }) {
  // FFmpeg ile işle
  const processedUrl = await ffmpegTranscode(rawUrl);
  const thumbnailUrl = await generateThumbnail(rawUrl);
  
  // DB güncelle
  await Media.findByIdAndUpdate(mediaId, {
    status: 'ready',
    url: processedUrl,
    thumbnailUrl,
  });
  
  // Event emit
  events.emit('media.processed', { mediaId });
}
```

**Kullanım:** Video processing, email sending, batch operations

---

## İletişim Özeti

```
┌─────────────────────────────────────────────────────────────────┐
│                    MODÜLLER ARASI İLETİŞİM                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐                                               │
│  │ Direct Call  │  Sync, response gerekli                       │
│  │              │  user = await usersService.getProfile(id)     │
│  └──────────────┘                                               │
│         │                                                       │
│         │  Ne zaman?                                            │
│         │  • Response'a data dahil edilecek                     │
│         │  • İşlem sırası önemli                                │
│         │  • Hata handle edilecek                               │
│         ▼                                                       │
│  ┌──────────────┐                                               │
│  │ EventEmitter │  Async, fire-and-forget, in-memory            │
│  │              │  events.emit('post.created', { post })        │
│  └──────────────┘                                               │
│         │                                                       │
│         │  Ne zaman?                                            │
│         │  • Side effects (notification, cache)                 │
│         │  • Caller sonucu beklemeyecek                         │
│         │  • Kaybedilse kritik değil                            │
│         ▼                                                       │
│  ┌──────────────┐                                               │
│  │    BullMQ    │  Async, persistent, retry                     │
│  │              │  mediaQueue.add('transcode', data)            │
│  └──────────────┘                                               │
│                                                                 │
│         Ne zaman?                                               │
│         • Ağır işler (video, email)                             │
│         • Retry gerekli                                         │
│         • İşlem süresi uzun (>1s)                               │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Data Flow Örnekleri

### 1. Post Oluşturma

```
1. Client ──────────────────► API
   POST /v1/posts {text, mediaIds}
   
2. JWT Middleware ──────────► Verify token
   Extract userId
   
3. PostsService.create()
   │
   ├── Validate mediaIds (Media modülü)
   ├── Extract hashtags & mentions
   ├── Save to MongoDB
   │
   └── events.emit('post.created', { post })
         │
         ├──► FeedService.invalidateCache()
         ├──► NotificationsService.notifyMentions()
         └──► TrendingService.updateHashtags()
   
4. Return 201 Created {post}
```

### 2. Mesaj Gönderme (WebSocket)

```
1. Client A ────────────────► WebSocket
   message:send {conversationId, encrypted}
   
2. MessagingGateway
   │
   ├── Verify JWT (socket auth)
   ├── Validate conversation membership
   │
   └── MessagingService.sendMessage()
         │
         ├── Save to MongoDB
         ├── Redis: Check if User B online
         │
         ├── ONLINE:
         │   └── WebSocket emit to User B
         │
         └── OFFLINE:
             └── events.emit('message.sent', {recipientId})
                   │
                   └──► NotificationsService.sendPush()
   
3. WebSocket emit to Client A
   message:sent {messageId, sentAt}
```

### 3. Video Upload

```
1. Client ──────────────────► API
   POST /v1/media/upload (multipart)
   
2. MediaService.uploadVideo()
   │
   ├── Upload raw file to GCS
   ├── Create Media record (status: processing)
   │
   └── mediaQueue.add('transcode', {mediaId, rawUrl})
   
3. Return 202 Accepted {mediaId, status: 'processing'}

--- Background (BullMQ Worker) ---

4. MediaWorker processes job
   │
   ├── Download from GCS
   ├── FFmpeg transcode (multiple resolutions)
   ├── Generate thumbnail
   ├── Upload processed files to GCS
   │
   └── Update Media record (status: ready)
         │
         └── events.emit('media.processed', {mediaId})

5. Client polls or receives push
   GET /v1/media/{mediaId} → {status: 'ready', url, thumbnailUrl}
```

---

## Caching Strategy

### Redis Key Patterns

| Pattern | Data | TTL | Invalidation |
|---------|------|-----|--------------|
| `user:{id}` | User profile | 5 min | On update |
| `user:{id}:settings` | User settings | 5 min | On update |
| `post:{id}` | Post data | 5 min | On update/delete |
| `feed:home:{userId}:{cursor}` | Feed page | 1 min | On new post (event) |
| `feed:explore:{cursor}` | Explore feed | 1 min | Scheduled refresh |
| `following:{userId}` | Following IDs (Set) | 5 min | On follow/unfollow |
| `followers:{userId}` | Follower IDs (Set) | 5 min | On follow/unfollow |
| `trending:hashtags` | Trending tags | 5 min | Scheduled job |
| `flags:all` | All feature flags | 60 sec | On flag update |
| `online:{userId}` | Online status | 60 sec | Heartbeat refresh |
| `typing:{convId}:{userId}` | Typing state | 3 sec | Auto expire |
| `session:{token}` | Session data | 7 days | On logout |
| `rate:{ip}:{endpoint}` | Rate limit counter | 1 min | Auto expire |

### Cache Service

```typescript
// shared/cache/cache.service.ts
export class CacheService {
  constructor(private redis: Redis) {}

  async get<T>(key: string): Promise<T | null> {
    const data = await this.redis.get(key);
    return data ? JSON.parse(data) : null;
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.redis.setex(key, ttlSeconds, JSON.stringify(value));
  }

  async del(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async invalidatePattern(pattern: string): Promise<void> {
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}
```

### Cache Invalidation via Events

```typescript
// users/users.service.ts
async updateProfile(userId: string, data: UpdateProfileDto) {
  const user = await User.findByIdAndUpdate(userId, data, { new: true });
  
  // Event emit - cache invalidation
  events.emit('user.updated', { userId });
  
  return user;
}

// Cache listener
events.on('user.updated', async ({ userId }) => {
  await cache.del(`user:${userId}`);
  await cache.del(`user:${userId}:settings`);
});

events.on('post.created', async ({ post }) => {
  // Takipçilerin feed cache'ini invalidate et
  const followers = await cache.get<string[]>(`followers:${post.authorId}`);
  if (followers) {
    await Promise.all(
      followers.map(followerId => 
        cache.invalidatePattern(`feed:home:${followerId}:*`)
      )
    );
  }
});
```

---

## Security

### Authentication Flow

```
┌────────────┐                              ┌────────────┐
│   Client   │                              │    API     │
└─────┬──────┘                              └─────┬──────┘
      │                                           │
      │ POST /auth/login {email, password}        │
      │──────────────────────────────────────────►│
      │                                           │
      │                              Validate credentials
      │                              Generate tokens
      │                                           │
      │  {accessToken, refreshToken, user}        │
      │◄──────────────────────────────────────────│
      │                                           │
      │ GET /posts                                │
      │ Authorization: Bearer {accessToken}       │
      │──────────────────────────────────────────►│
      │                                           │
      │                              JWT Middleware
      │                              Verify & decode
      │                              Attach user to request
      │                                           │
      │  {posts}                                  │
      │◄──────────────────────────────────────────│
      │                                           │
      │ POST /auth/refresh {refreshToken}         │
      │──────────────────────────────────────────►│
      │                                           │
      │                              Validate refresh token
      │                              Rotate token
      │                              Generate new access token
      │                                           │
      │  {accessToken, refreshToken}              │
      │◄──────────────────────────────────────────│
```

### Token Strategy

| Token | Lifetime | Storage (Client) | Storage (Server) |
|-------|----------|------------------|------------------|
| Access Token | 15 min | Memory | - (stateless) |
| Refresh Token | 7 days | Secure Storage | MongoDB (sessions) |

### JWT Middleware

```typescript
// shared/middlewares/auth.middleware.ts
export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    // 1. Verify JWT
    await request.jwtVerify();
    
    // 2. Check blacklist (logout all devices)
    const blacklisted = await redis.get(`blacklist:user:${request.user.userId}`);
    if (blacklisted) {
      throw new Error('Token revoked');
    }
    
  } catch (err) {
    reply.code(401).send({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' },
    });
  }
}
```

### Rate Limiting

| Scope | Limit | Window |
|-------|-------|--------|
| IP (global) | 100 req | 1 min |
| IP (auth endpoints) | 10 req | 1 min |
| User (global) | 300 req | 1 min |
| User (post creation) | 30 req | 1 min |
| WebSocket events | 60 msg | 1 min |

```typescript
// plugins/rate-limit.ts
await app.register(rateLimit, {
  global: true,
  max: 100,
  timeWindow: '1 minute',
  keyGenerator: (request) => {
    return request.user?.userId || request.ip;
  },
  errorResponseBuilder: () => ({
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests' },
  }),
});

// Route-specific limits
app.post('/auth/login', {
  config: {
    rateLimit: { max: 10, timeWindow: '1 minute' },
  },
  handler: loginHandler,
});
```

### Security Measures

| Measure | Implementation |
|---------|----------------|
| HTTPS | Cloud Load Balancer (TLS 1.3) |
| JWT | RS256 or HS256 with strong secret |
| Password | bcrypt (cost 12) |
| E2EE | X25519 + AES-256-GCM |
| Headers | @fastify/helmet |
| CORS | @fastify/cors (whitelist) |
| Rate Limit | @fastify/rate-limit |
| Input Validation | Zod + JSON Schema |
| SQL Injection | N/A (MongoDB) |
| XSS | Input sanitization |

---

## Error Handling

### Error Response Format

```json
{
  "success": false,
  "error": {
    "code": "USER_NOT_FOUND",
    "message": "User with this ID was not found",
    "details": {
      "field": "userId",
      "value": "invalid-id"
    }
  }
}
```

### AppError Class

```typescript
// shared/errors/app-error.ts
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }

  static badRequest(message: string, code = 'BAD_REQUEST') {
    return new AppError(400, code, message);
  }

  static unauthorized(message = 'Unauthorized') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'Forbidden') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(resource = 'Resource') {
    return new AppError(404, 'NOT_FOUND', `${resource} not found`);
  }

  static conflict(message: string, code = 'CONFLICT') {
    return new AppError(409, code, message);
  }
}
```

### Global Error Handler

```typescript
// plugins/error-handler.ts
app.setErrorHandler((error, request, reply) => {
  request.log.error(error);

  // AppError
  if (error instanceof AppError) {
    return reply.code(error.statusCode).send({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
  }

  // Validation Error
  if (error.validation) {
    return reply.code(400).send({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input',
        details: error.validation,
      },
    });
  }

  // Default 500
  return reply.code(500).send({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: isProd ? 'An error occurred' : error.message,
    },
  });
});
```

---

## Monitoring & Logging

### Structured Logging (Pino)

```typescript
// Fastify built-in Pino logger
const app = Fastify({
  logger: {
    level: isProd ? 'info' : 'debug',
    transport: isProd ? undefined : { target: 'pino-pretty' },
  },
});

// Request logging (automatic)
// {"level":30,"time":1642000000,"req":{"method":"GET","url":"/posts"},"res":{"statusCode":200},"responseTime":45}

// Custom logging
request.log.info({ userId, action: 'post.create' }, 'User created post');
```

### Health Check

```typescript
app.get('/health', async () => ({
  status: 'ok',
  timestamp: new Date().toISOString(),
  uptime: process.uptime(),
  memory: process.memoryUsage(),
}));

app.get('/health/ready', async () => {
  // Check dependencies
  const mongoOk = mongoose.connection.readyState === 1;
  const redisOk = redis.status === 'ready';
  
  if (!mongoOk || !redisOk) {
    throw AppError.internal('Dependencies not ready');
  }
  
  return { status: 'ready' };
});
```

### Metrics (Future)

```
- Request latency (p50, p95, p99)
- Request count by endpoint
- Error rate
- Active WebSocket connections
- Cache hit/miss ratio
- Background job queue size
- Memory/CPU usage
```

---

## Deployment

### CI/CD Pipeline (GitHub Actions)

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run lint
      - run: npm run test

  build-deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - uses: google-github-actions/auth@v2
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}
      
      - uses: google-github-actions/setup-gcloud@v2
      
      - name: Build & Push Docker
        run: |
          gcloud builds submit --tag gcr.io/$PROJECT_ID/superapp-api
      
      - name: Deploy to Cloud Run
        run: |
          gcloud run deploy superapp-api \
            --image gcr.io/$PROJECT_ID/superapp-api \
            --region europe-west1 \
            --allow-unauthenticated
```

### Dockerfile

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "dist/index.js"]
```

---

## Scaling

### Current (MVP)

```
┌─────────────────────────────────────┐
│         Cloud Run (1 instance)      │
│                                     │
│  min: 0, max: 3                     │
│  CPU: 1, Memory: 512MB              │
│  Concurrency: 100                   │
│                                     │
│  Auto-scale: CPU > 70%              │
└─────────────────────────────────────┘
```

### Growth (10K+ DAU)

```
┌─────────────────────────────────────┐
│         Cloud Run (auto-scale)      │
│                                     │
│  min: 1, max: 10                    │
│  CPU: 2, Memory: 1GB                │
│  Concurrency: 200                   │
│                                     │
└─────────────────────────────────────┘

MongoDB Atlas: M10 → M30
Redis: 1GB → 5GB Standard HA
```

### Microservice Extraction (When Needed)

```
Tetikleyiciler:
• Messaging yoğun WebSocket → messaging-service ayır
• Media processing CPU → media-service ayır
• Farklı team'ler → Domain boundary'de ayır
• Farklı scaling → İhtiyaca göre ayır

İlk adaylar:
1. messaging-service (WebSocket, ayrı scaling)
2. media-service (CPU-intensive)
3. notification-service (async, queue-based)
```

---

## Disaster Recovery

### Backup Strategy

| Data | Method | Frequency | Retention |
|------|--------|-----------|-----------|
| MongoDB | Atlas continuous backup | Continuous | 7 days point-in-time |
| Redis | Memorystore snapshot | Daily | 3 days |
| Media | GCS (11 9's durability) | N/A | Lifecycle policy |
| Logs | Cloud Logging | Real-time | 30 days |

### Recovery Objectives

```
RPO (Recovery Point Objective): < 1 hour
RTO (Recovery Time Objective): < 4 hours
```

---

## Sonraki Adımlar (Microservice Geçişi)

Monolith'ten microservice'e geçiş gerektiren sinyaller:

| Sinyal | Aksiyon |
|--------|---------|
| Single module high CPU | O modülü ayır |
| Different scaling needs | Ayrı deploy |
| Team growth (3+ dev) | Domain boundary |
| Deploy bottleneck | Bağımsız release |
| 50K+ concurrent | Kritik path'leri ayır |

**Öncelik sırası:**
1. `messaging-service` - WebSocket ayrı scale
2. `media-service` - CPU-intensive işler
3. `notification-service` - Async, queue-based
4. Gerisini monolith'te tut
