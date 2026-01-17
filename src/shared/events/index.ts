// backend/src/shared/events/index.ts

/**
 * Events Module Exports
 */

export { emitter, events, emit, on, once, off } from './emitter.js';
export * from './types.js';
export { initEventHandlers } from './handlers/index.js';
