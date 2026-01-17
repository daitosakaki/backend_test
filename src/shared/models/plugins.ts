// backend/src/shared/models/plugins.ts

/**
 * Mongoose Plugins
 * Reusable plugins for Mongoose schemas
 */

import { Schema, Document, Query } from 'mongoose';

// ==================== SOFT DELETE PLUGIN ====================

export interface SoftDeleteDocument extends Document {
  deletedAt?: Date;
  isDeleted: boolean;
  softDelete(): Promise<this>;
  restore(): Promise<this>;
}

/**
 * Soft delete plugin
 * Adds deletedAt field and isDeleted virtual
 * Automatically filters out deleted documents
 */
export function softDeletePlugin(schema: Schema): void {
  // Add deletedAt field
  schema.add({
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
  });

  // Add isDeleted virtual
  schema.virtual('isDeleted').get(function (this: SoftDeleteDocument) {
    return this.deletedAt != null;
  });

  // Instance method to soft delete
  schema.methods.softDelete = async function (this: SoftDeleteDocument) {
    this.deletedAt = new Date();
    return this.save();
  };

  // Instance method to restore
  schema.methods.restore = async function (this: SoftDeleteDocument) {
    this.deletedAt = undefined;
    return this.save();
  };

  // Pre-find hooks to exclude deleted documents
  const preFind = function (this: Query<any, any>) {
    // Only apply if not explicitly querying for deleted
    const conditions = this.getQuery();
    if (conditions.deletedAt === undefined) {
      this.where({ deletedAt: null });
    }
  };

  schema.pre('find', preFind);
  schema.pre('findOne', preFind);
  schema.pre('findOneAndUpdate', preFind);
  schema.pre('countDocuments', preFind);
}

// ==================== PAGINATION PLUGIN ====================

export interface PaginationOptions {
  page?: number;
  limit?: number;
  sort?: Record<string, 1 | -1>;
}

// Import PaginatedResult from utils to avoid duplicate definition
// Plugin-specific paginated result (different from cursor-based pagination)
export interface PluginPaginatedResult<T> {
  docs: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Pagination plugin
 * Adds paginate static method
 */
export function paginationPlugin(schema: Schema): void {
  schema.statics.paginate = async function <T extends Document>(
    this: import('mongoose').Model<T>,
    query: Record<string, unknown> = {},
    options: PaginationOptions = {}
  ): Promise<PluginPaginatedResult<T>> {
    const { page = 1, limit = 20, sort = { createdAt: -1 } } = options;

    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      this.find(query).sort(sort).skip(skip).limit(limit).exec(),
      this.countDocuments(query).exec(),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      docs: docs as T[],
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  };
}

// ==================== LAST MODIFIED PLUGIN ====================

/**
 * Last modified by plugin
 * Tracks who last modified the document
 */
export function lastModifiedPlugin(schema: Schema): void {
  schema.add({
    lastModifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  });

  // Note: The actual user ID should be set manually before saving
  // This plugin just adds the field
}

// ==================== AUDIT LOG PLUGIN ====================

export interface AuditEntry {
  action: 'create' | 'update' | 'delete';
  userId?: string;
  timestamp: Date;
  changes?: Record<string, { old: unknown; new: unknown }>;
}

/**
 * Audit log plugin
 * Tracks changes to documents
 */
export function auditPlugin(schema: Schema): void {
  schema.add({
    auditLog: {
      type: [
        {
          action: { type: String, enum: ['create', 'update', 'delete'] },
          userId: { type: Schema.Types.ObjectId, ref: 'User' },
          timestamp: { type: Date, default: Date.now },
          changes: Schema.Types.Mixed,
        },
      ],
      default: [],
      select: false, // Not included by default in queries
    },
  });

  // Track changes on save
  schema.pre('save', function (next) {
    if (this.isNew) {
      (this as any).auditLog.push({
        action: 'create',
        timestamp: new Date(),
      });
    } else if (this.isModified()) {
      const changes: Record<string, { old: unknown; new: unknown }> = {};
      const modifiedPaths = this.modifiedPaths();

      for (const path of modifiedPaths) {
        if (path !== 'auditLog' && path !== 'updatedAt') {
          changes[path] = {
            old: this.get(path, null, { getters: false }),
            new: (this as any)[path],
          };
        }
      }

      if (Object.keys(changes).length > 0) {
        (this as any).auditLog.push({
          action: 'update',
          timestamp: new Date(),
          changes,
        });
      }
    }

    next();
  });
}

// ==================== AUTO INCREMENT PLUGIN ====================

/**
 * Auto increment plugin for numeric IDs
 */
export function autoIncrementPlugin(
  schema: Schema,
  options: { field?: string; startAt?: number } = {}
): void {
  const { field = 'numericId', startAt = 1 } = options;

  schema.add({
    [field]: {
      type: Number,
      unique: true,
    },
  });

  schema.pre('save', async function (next) {
    if (this.isNew && !(this as any)[field]) {
      const Model = this.constructor as any;
      const lastDoc = await Model.findOne({}, { [field]: 1 })
        .sort({ [field]: -1 })
        .lean();

      (this as any)[field] = lastDoc ? lastDoc[field] + 1 : startAt;
    }
    next();
  });
}

// ==================== TIMESTAMP UPDATE PLUGIN ====================

/**
 * Plugin to track last activity/seen time
 */
export function lastSeenPlugin(schema: Schema): void {
  schema.add({
    lastSeenAt: {
      type: Date,
      index: true,
    },
  });

  schema.methods.updateLastSeen = async function () {
    this.lastSeenAt = new Date();
    return this.save();
  };
}
