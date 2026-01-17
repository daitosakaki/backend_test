// backend/src/shared/cache/cache.service.ts

/**
 * Cache Service
 * Redis-based caching service with typed methods
 */

import { Redis } from 'ioredis';

// ==================== TYPES ====================

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string;
}

export interface CacheSetOptions {
  ttl?: number;
  nx?: boolean; // Only set if not exists
  xx?: boolean; // Only set if exists
}

// ==================== SERVICE CLASS ====================

export class CacheService {
  private prefix: string;
  private defaultTtl: number;

  constructor(
    private redis: Redis,
    options: CacheOptions = {}
  ) {
    this.prefix = options.prefix || 'cache';
    this.defaultTtl = options.ttl || 300; // 5 minutes default
  }

  // ==================== KEY MANAGEMENT ====================

  /**
   * Build cache key with prefix
   */
  private buildKey(key: string): string {
    return `${this.prefix}:${key}`;
  }

  // ==================== BASIC OPERATIONS ====================

  /**
   * Get a cached value
   */
  async get<T>(key: string): Promise<T | null> {
    const data = await this.redis.get(this.buildKey(key));
    if (!data) return null;

    try {
      return JSON.parse(data) as T;
    } catch {
      return data as unknown as T;
    }
  }

  /**
   * Set a cached value
   * @param key Cache key
   * @param value Value to cache
   * @param optionsOrTtl Either CacheSetOptions object or TTL in seconds
   */
  async set(key: string, value: unknown, optionsOrTtl?: CacheSetOptions | number): Promise<void> {
    const options: CacheSetOptions = typeof optionsOrTtl === 'number' 
      ? { ttl: optionsOrTtl } 
      : optionsOrTtl || {};
    const { ttl = this.defaultTtl, nx, xx } = options;
    const fullKey = this.buildKey(key);
    const data = typeof value === 'string' ? value : JSON.stringify(value);

    if (nx) {
      await this.redis.set(fullKey, data, 'EX', ttl, 'NX');
    } else if (xx) {
      await this.redis.set(fullKey, data, 'EX', ttl, 'XX');
    } else {
      await this.redis.setex(fullKey, ttl, data);
    }
  }

  /**
   * Delete a cached value
   */
  async del(key: string): Promise<void> {
    await this.redis.del(this.buildKey(key));
  }

  /**
   * Delete multiple keys by pattern
   */
  async delPattern(pattern: string): Promise<number> {
    const fullPattern = this.buildKey(pattern);
    const keys = await this.redis.keys(fullPattern);
    
    if (keys.length === 0) return 0;
    
    return this.redis.del(...keys);
  }

  /**
   * Check if key exists
   */
  async exists(key: string): Promise<boolean> {
    const result = await this.redis.exists(this.buildKey(key));
    return result === 1;
  }

  /**
   * Set expiry on existing key
   */
  async expire(key: string, ttl: number): Promise<boolean> {
    const result = await this.redis.expire(this.buildKey(key), ttl);
    return result === 1;
  }

  /**
   * Get remaining TTL
   */
  async ttl(key: string): Promise<number> {
    return this.redis.ttl(this.buildKey(key));
  }

  // ==================== COUNTER OPERATIONS ====================

  /**
   * Increment a counter
   */
  async incr(key: string): Promise<number> {
    return this.redis.incr(this.buildKey(key));
  }

  /**
   * Increment by a specific amount
   */
  async incrBy(key: string, value: number): Promise<number> {
    return this.redis.incrby(this.buildKey(key), value);
  }

  /**
   * Decrement a counter
   */
  async decr(key: string): Promise<number> {
    return this.redis.decr(this.buildKey(key));
  }

  /**
   * Decrement by a specific amount
   */
  async decrBy(key: string, value: number): Promise<number> {
    return this.redis.decrby(this.buildKey(key), value);
  }

  // ==================== HASH OPERATIONS ====================

  /**
   * Set hash field
   */
  async hset(key: string, field: string, value: unknown): Promise<void> {
    const data = typeof value === 'string' ? value : JSON.stringify(value);
    await this.redis.hset(this.buildKey(key), field, data);
  }

  /**
   * Get hash field
   */
  async hget<T>(key: string, field: string): Promise<T | null> {
    const data = await this.redis.hget(this.buildKey(key), field);
    if (!data) return null;

    try {
      return JSON.parse(data) as T;
    } catch {
      return data as unknown as T;
    }
  }

  /**
   * Get all hash fields
   */
  async hgetall<T extends Record<string, unknown>>(key: string): Promise<T | null> {
    const data = await this.redis.hgetall(this.buildKey(key));
    if (!data || Object.keys(data).length === 0) return null;

    const result: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(data)) {
      try {
        result[field] = JSON.parse(value);
      } catch {
        result[field] = value;
      }
    }
    return result as T;
  }

  /**
   * Delete hash field
   */
  async hdel(key: string, field: string): Promise<void> {
    await this.redis.hdel(this.buildKey(key), field);
  }

  // ==================== SET OPERATIONS ====================

  /**
   * Add to set
   */
  async sadd(key: string, ...members: string[]): Promise<number> {
    return this.redis.sadd(this.buildKey(key), ...members);
  }

  /**
   * Remove from set
   */
  async srem(key: string, ...members: string[]): Promise<number> {
    return this.redis.srem(this.buildKey(key), ...members);
  }

  /**
   * Check set membership
   */
  async sismember(key: string, member: string): Promise<boolean> {
    const result = await this.redis.sismember(this.buildKey(key), member);
    return result === 1;
  }

  /**
   * Get all set members
   */
  async smembers(key: string): Promise<string[]> {
    return this.redis.smembers(this.buildKey(key));
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Get or set pattern (cache-aside)
   */
  async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttl?: number
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    const value = await fetcher();
    await this.set(key, value, { ttl });
    return value;
  }

  /**
   * Invalidate cache by tags
   */
  async invalidateTags(tags: string[]): Promise<void> {
    for (const tag of tags) {
      await this.delPattern(`*:${tag}:*`);
    }
  }

  /**
   * Get cache stats
   */
  async getStats(): Promise<{
    keys: number;
    memory: string;
  }> {
    const info = await this.redis.info('memory');
    const keyCount = await this.redis.dbsize();

    const memoryMatch = info.match(/used_memory_human:(\S+)/);
    const memory = memoryMatch ? memoryMatch[1] : 'unknown';

    return {
      keys: keyCount,
      memory,
    };
  }
}

// ==================== FACTORY FUNCTION ====================

/**
 * Create a cache service instance
 */
export function createCacheService(redis: Redis, options?: CacheOptions): CacheService {
  return new CacheService(redis, options);
}
