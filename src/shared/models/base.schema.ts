// backend/src/shared/models/base.schema.ts

/**
 * Base Schema Configuration
 * Common schema options and transformations for Mongoose models
 */

import { SchemaOptions } from 'mongoose';

// ==================== COMMON SCHEMA OPTIONS ====================

/**
 * Transform function for document serialization
 * - Converts _id to id
 * - Removes __v
 * - Removes sensitive fields
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function transformDocument(_doc: unknown, ret: any): any {
  // Convert _id to id
  ret.id = ret._id?.toString?.() ?? ret._id;
  delete ret._id;

  // Remove version key
  delete ret.__v;

  // Remove password hash if present
  delete ret.passwordHash;

  return ret;
}

/**
 * Default schema options for all models
 */
export const baseSchemaOptions: SchemaOptions = {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: transformDocument,
  },
  toObject: {
    virtuals: true,
    transform: transformDocument,
  },
};

// ==================== SCHEMA OPTION PRESETS ====================

/**
 * Schema options for models with soft delete
 */
export const softDeleteSchemaOptions: SchemaOptions = {
  ...baseSchemaOptions,
};

/**
 * Schema options for embedded documents (no timestamps)
 */
export const embeddedSchemaOptions: SchemaOptions = {
  _id: false,
  toJSON: {
    virtuals: true,
    transform: (_: unknown, ret: any) => {
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
};

/**
 * Schema options for models that should not include timestamps
 */
export const noTimestampsSchemaOptions: SchemaOptions = {
  ...baseSchemaOptions,
  timestamps: false,
};

// ==================== COMMON FIELD DEFINITIONS ====================

/**
 * Status field options
 */
export const statusFieldOptions = {
  type: String,
  enum: ['active', 'deleted', 'hidden'],
  default: 'active',
  index: true,
};

/**
 * User reference field
 */
export const userRefField = {
  type: 'ObjectId',
  ref: 'User',
  required: true,
  index: true,
};

/**
 * Optional user reference field
 */
export const optionalUserRefField = {
  type: 'ObjectId',
  ref: 'User',
  index: true,
};

// ==================== INDEX DEFINITIONS ====================

/**
 * Common compound indexes
 */
export const commonIndexes = {
  // Status + createdAt for active items listing
  statusCreatedAt: { status: 1, createdAt: -1 },
  // Author timeline
  authorTimeline: { authorId: 1, createdAt: -1 },
  // User reference with status
  userStatus: { userId: 1, status: 1 },
};
