// backend/src/shared/index.ts

/**
 * Shared Module Exports
 * Central export point for all shared utilities and services
 */

// Errors
export * from './errors/index.js';

// Events
export * from './events/index.js';

// Utils (includes PaginatedResult)
export * from './utils/index.js';

// Middlewares
export * from './middlewares/index.js';

// Types
export * from './types/index.js';

// Models (excluding PaginatedResult which is already exported from utils)
export {
  baseSchemaOptions,
  softDeleteSchemaOptions,
  embeddedSchemaOptions,
  noTimestampsSchemaOptions,
  statusFieldOptions,
  userRefField,
  optionalUserRefField,
  commonIndexes,
} from './models/base.schema.js';

export {
  softDeletePlugin,
  paginationPlugin,
  type SoftDeleteDocument,
  type PaginationOptions,
  type PluginPaginatedResult,
} from './models/plugins.js';

// Cache
export * from './cache/index.js';
