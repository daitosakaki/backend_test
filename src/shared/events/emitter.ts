// backend/src/shared/events/emitter.ts

/**
 * Event Emitter
 * Central event bus for application-wide events
 * Uses Node.js native EventEmitter for simplicity
 */

import { EventEmitter as NodeEventEmitter } from 'events';
import type { AppEvents } from './types.js';

// ==================== TYPED EVENT EMITTER ====================

class TypedEventEmitter {
  private ee = new NodeEventEmitter();

  constructor() {
    // Increase max listeners to avoid warnings
    this.ee.setMaxListeners(100);
  }

  emit<K extends keyof AppEvents>(event: K, data: AppEvents[K]): boolean {
    return this.ee.emit(event as string, data);
  }

  // Also allow emitting any string event for flexibility
  emitAny(event: string, data: any): boolean {
    return this.ee.emit(event, data);
  }

  on<K extends keyof AppEvents>(event: K, listener: (data: AppEvents[K]) => void): this {
    this.ee.on(event as string, listener as any);
    return this;
  }

  // Also allow listening to any string event
  onAny(event: string, listener: (data: any) => void): this {
    this.ee.on(event, listener);
    return this;
  }

  once<K extends keyof AppEvents>(event: K, listener: (data: AppEvents[K]) => void): this {
    this.ee.once(event as string, listener as any);
    return this;
  }

  off<K extends keyof AppEvents>(event: K, listener: (data: AppEvents[K]) => void): this {
    this.ee.off(event as string, listener as any);
    return this;
  }

  removeListener<K extends keyof AppEvents>(
    event: K,
    listener: (data: AppEvents[K]) => void
  ): this {
    this.ee.removeListener(event as string, listener as any);
    return this;
  }

  removeAllListeners(event?: keyof AppEvents | string): this {
    this.ee.removeAllListeners(event as string);
    return this;
  }
}

// ==================== SINGLETON INSTANCE ====================

export const emitter = new TypedEventEmitter();

// ==================== CONVENIENCE FUNCTIONS ====================

/**
 * Emit an event
 */
export function emit<K extends keyof AppEvents>(event: K, data: AppEvents[K]): void {
  emitter.emit(event, data);
}

/**
 * Subscribe to an event
 */
export function on<K extends keyof AppEvents>(
  event: K,
  listener: (data: AppEvents[K]) => void
): void {
  emitter.on(event, listener);
}

/**
 * Subscribe to an event once
 */
export function once<K extends keyof AppEvents>(
  event: K,
  listener: (data: AppEvents[K]) => void
): void {
  emitter.once(event, listener);
}

/**
 * Unsubscribe from an event
 */
export function off<K extends keyof AppEvents>(
  event: K,
  listener: (data: AppEvents[K]) => void
): void {
  emitter.off(event, listener);
}

// Legacy alias
export const events = emitter;
