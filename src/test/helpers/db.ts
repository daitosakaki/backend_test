// backend/test/helpers/db.ts

/**
 * Database Test Helpers
 * Utilities for database operations in tests
 */

import mongoose, { Types, Model, Document } from 'mongoose';

// ==================== TYPES ====================

export interface QueryOptions {
  limit?: number;
  skip?: number;
  sort?: Record<string, 1 | -1>;
}

// ==================== CONNECTION HELPERS ====================

/**
 * Check if database is connected
 */
export function isConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Wait for database connection
 */
export async function waitForConnection(timeout = 10000): Promise<void> {
  const start = Date.now();

  while (!isConnected()) {
    if (Date.now() - start > timeout) {
      throw new Error('Database connection timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

// ==================== COLLECTION HELPERS ====================

/**
 * Clear all collections
 */
export async function clearDatabase(): Promise<void> {
  const collections = mongoose.connection.collections;

  for (const key in collections) {
    await collections[key].deleteMany({});
  }
}

/**
 * Clear specific collection
 */
export async function clearCollection(collectionName: string): Promise<void> {
  const collection = mongoose.connection.collections[collectionName];
  if (collection) {
    await collection.deleteMany({});
  }
}

/**
 * Drop all collections
 */
export async function dropDatabase(): Promise<void> {
  const collections = mongoose.connection.collections;

  for (const key in collections) {
    await collections[key].drop().catch(() => {
      // Collection might not exist
    });
  }
}

/**
 * Get collection count
 */
export async function getCollectionCount(collectionName: string): Promise<number> {
  const collection = mongoose.connection.collections[collectionName];
  if (!collection) return 0;
  return collection.countDocuments();
}

// ==================== DOCUMENT HELPERS ====================

/**
 * Create a valid ObjectId
 */
export function createObjectId(): Types.ObjectId {
  return new Types.ObjectId();
}

/**
 * Create multiple ObjectIds
 */
export function createObjectIds(count: number): Types.ObjectId[] {
  return Array.from({ length: count }, () => createObjectId());
}

/**
 * Check if string is valid ObjectId
 */
export function isValidObjectId(id: string): boolean {
  return Types.ObjectId.isValid(id);
}

/**
 * Convert string to ObjectId
 */
export function toObjectId(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

// ==================== QUERY HELPERS ====================

/**
 * Find documents with pagination
 */
export async function findWithPagination<T extends Document>(
  model: Model<T>,
  filter: Record<string, unknown> = {},
  options: QueryOptions = {}
): Promise<T[]> {
  const { limit = 10, skip = 0, sort = { createdAt: -1 } } = options;

  return model
    .find(filter)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .exec();
}

/**
 * Count documents matching filter
 */
export async function countDocuments<T extends Document>(
  model: Model<T>,
  filter: Record<string, unknown> = {}
): Promise<number> {
  return model.countDocuments(filter);
}

/**
 * Check if document exists
 */
export async function documentExists<T extends Document>(
  model: Model<T>,
  filter: Record<string, unknown>
): Promise<boolean> {
  const count = await model.countDocuments(filter);
  return count > 0;
}

// ==================== SEED HELPERS ====================

/**
 * Seed multiple documents
 */
export async function seedDocuments<T extends Document>(
  model: Model<T>,
  data: Partial<T>[]
): Promise<T[]> {
  return model.insertMany(data) as Promise<T[]>;
}

/**
 * Create single document
 */
export async function createDocument<T extends Document>(
  model: Model<T>,
  data: Partial<T>
): Promise<T> {
  return model.create(data);
}

// ==================== TRANSACTION HELPERS ====================

/**
 * Run operation in transaction
 */
export async function withTransaction<T>(
  operation: (session: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const result = await operation(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
}

// ==================== ASSERTION HELPERS ====================

/**
 * Assert document fields match expected values
 */
export function assertDocumentFields(
  actual: Record<string, unknown>,
  expected: Record<string, unknown>
): void {
  for (const [key, value] of Object.entries(expected)) {
    if (actual[key] !== value) {
      throw new Error(
        `Expected ${key} to be ${JSON.stringify(value)} but got ${JSON.stringify(actual[key])}`
      );
    }
  }
}

/**
 * Assert document exists in collection
 */
export async function assertDocumentExists<T extends Document>(
  model: Model<T>,
  filter: Record<string, unknown>
): Promise<void> {
  const exists = await documentExists(model, filter);
  if (!exists) {
    throw new Error(`Expected document to exist with filter: ${JSON.stringify(filter)}`);
  }
}

/**
 * Assert document does not exist in collection
 */
export async function assertDocumentNotExists<T extends Document>(
  model: Model<T>,
  filter: Record<string, unknown>
): Promise<void> {
  const exists = await documentExists(model, filter);
  if (exists) {
    throw new Error(`Expected document to not exist with filter: ${JSON.stringify(filter)}`);
  }
}

// ==================== INDEX HELPERS ====================

/**
 * Ensure indexes are created
 */
export async function ensureIndexes<T extends Document>(model: Model<T>): Promise<void> {
  await model.ensureIndexes();
}

/**
 * Get collection indexes
 */
export async function getIndexes(collectionName: string): Promise<unknown[]> {
  const collection = mongoose.connection.collections[collectionName];
  if (!collection) return [];
  return collection.indexes();
}
