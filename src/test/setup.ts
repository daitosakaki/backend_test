// backend/test/setup.ts

/**
 * Test Setup
 * Global test configuration and database setup
 */

import { beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Redis from 'ioredis-mock';

// ==================== TYPES ====================

declare global {
  var mongoServer: MongoMemoryServer;
  var testRedis: Redis;
}

// ==================== MONGODB SETUP ====================

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  // Create MongoDB Memory Server
  mongoServer = await MongoMemoryServer.create({
    instance: {
      dbName: 'test',
    },
  });

  const uri = mongoServer.getUri();

  // Connect mongoose
  await mongoose.connect(uri, {
    maxPoolSize: 10,
  });

  global.mongoServer = mongoServer;

  console.log('✅ MongoDB Memory Server started');
});

afterAll(async () => {
  // Disconnect mongoose
  await mongoose.disconnect();

  // Stop MongoDB Memory Server
  if (mongoServer) {
    await mongoServer.stop();
  }

  console.log('✅ MongoDB Memory Server stopped');
});

// ==================== CLEANUP BETWEEN TESTS ====================

beforeEach(async () => {
  // Clear all collections before each test
  const collections = mongoose.connection.collections;

  for (const key in collections) {
    const collection = collections[key];
    await collection.deleteMany({});
  }
});

afterEach(() => {
  // Clear all mocks
  vi.clearAllMocks();
});

// ==================== REDIS MOCK ====================

// Create mock Redis instance for tests
global.testRedis = new Redis();

// ==================== ENVIRONMENT ====================

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-at-least-32-chars';
process.env.JWT_ACCESS_EXPIRES = '15m';
process.env.JWT_REFRESH_EXPIRES = '7d';
process.env.ADMIN_JWT_SECRET = 'test-admin-jwt-secret-key-32-chars';

// ==================== MOCK EXTERNAL SERVICES ====================

// Mock Firebase Admin
vi.mock('firebase-admin', () => ({
  initializeApp: vi.fn(),
  credential: {
    cert: vi.fn(),
  },
  messaging: () => ({
    send: vi.fn().mockResolvedValue('mock-message-id'),
    sendMulticast: vi.fn().mockResolvedValue({ successCount: 1, failureCount: 0 }),
  }),
}));

// Mock Google Cloud Storage
vi.mock('@google-cloud/storage', () => ({
  Storage: vi.fn().mockImplementation(() => ({
    bucket: vi.fn().mockReturnValue({
      file: vi.fn().mockReturnValue({
        save: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn().mockResolvedValue(undefined),
        exists: vi.fn().mockResolvedValue([true]),
        getSignedUrl: vi.fn().mockResolvedValue(['https://storage.example.com/mock-url']),
      }),
    }),
  })),
}));

// Mock BullMQ
vi.mock('bullmq', () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: vi.fn().mockResolvedValue({ id: 'mock-job-id' }),
    close: vi.fn().mockResolvedValue(undefined),
  })),
  Worker: vi.fn().mockImplementation(() => ({
    on: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined),
  })),
}));

// ==================== CONSOLE SUPPRESSION ====================

// Suppress console.log in tests (optional)
// Uncomment to silence logs during tests
// console.log = vi.fn();
// console.info = vi.fn();

// Keep console.error and console.warn for debugging
// console.error = vi.fn();
// console.warn = vi.fn();

// ==================== CUSTOM MATCHERS ====================

// Add custom matchers if needed
// expect.extend({
//   toBeValidObjectId(received) {
//     const pass = mongoose.Types.ObjectId.isValid(received);
//     return {
//       pass,
//       message: () =>
//         pass
//           ? `expected ${received} not to be a valid ObjectId`
//           : `expected ${received} to be a valid ObjectId`,
//     };
//   },
// });

// ==================== UTILITY EXPORTS ====================

export { mongoServer };
