// backend/src/modules/admin/admin-logs.model.ts

/**
 * Admin Logs Model
 * Mongoose model for admin action audit trail
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { IAdminLog, AdminLogAction, AdminLogTargetType } from './admin.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface AdminLogDocument extends Omit<IAdminLog, '_id'>, Document {
  _id: Types.ObjectId;
}

// ==================== MODEL INTERFACE ====================

export interface AdminLogModel extends Model<AdminLogDocument> {
  createLog(data: {
    adminId: string | Types.ObjectId;
    action: AdminLogAction;
    target?: {
      type: AdminLogTargetType;
      id?: string | Types.ObjectId;
    };
    details?: {
      before?: Record<string, unknown>;
      after?: Record<string, unknown>;
      reason?: string;
    };
    ip?: string;
    userAgent?: string;
  }): Promise<AdminLogDocument>;
  findByAdmin(
    adminId: string,
    options?: { limit?: number; cursor?: string }
  ): Promise<AdminLogDocument[]>;
  findByTarget(
    targetType: AdminLogTargetType,
    targetId: string
  ): Promise<AdminLogDocument[]>;
  findByAction(
    action: AdminLogAction,
    options?: { limit?: number; cursor?: string }
  ): Promise<AdminLogDocument[]>;
  findRecent(options?: {
    limit?: number;
    startDate?: Date;
    endDate?: Date;
  }): Promise<AdminLogDocument[]>;
}

// ==================== SCHEMA ====================

const adminLogSchema = new Schema<AdminLogDocument, AdminLogModel>(
  {
    adminId: {
      type: Schema.Types.ObjectId,
      ref: 'AdminUser',
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: [
        'user_banned',
        'user_suspended',
        'user_unsuspended',
        'user_unbanned',
        'user_verified',
        'user_unverified',
        'post_deleted',
        'post_hidden',
        'post_restored',
        'comment_deleted',
        'report_resolved',
        'report_dismissed',
        'flag_updated',
        'flag_created',
        'flag_deleted',
        'admin_created',
        'admin_updated',
        'admin_suspended',
        'settings_changed',
      ],
      required: true,
      index: true,
    },
    target: {
      type: {
        type: String,
        enum: ['user', 'post', 'comment', 'listing', 'report', 'flag', 'admin', 'system'],
      },
      id: {
        type: Schema.Types.ObjectId,
      },
    },
    details: {
      before: {
        type: Schema.Types.Mixed,
      },
      after: {
        type: Schema.Types.Mixed,
      },
      reason: {
        type: String,
        maxlength: 1000,
      },
    },
    ip: {
      type: String,
    },
    userAgent: {
      type: String,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'admin_logs',
  }
);

// ==================== INDEXES ====================

// Compound indexes for common queries
adminLogSchema.index({ adminId: 1, createdAt: -1 });
adminLogSchema.index({ action: 1, createdAt: -1 });
adminLogSchema.index({ 'target.type': 1, 'target.id': 1 });
adminLogSchema.index({ createdAt: -1 });

// TTL index - auto delete logs after 365 days
adminLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

// ==================== STATIC METHODS ====================

/**
 * Create admin action log
 */
adminLogSchema.statics.createLog = function (data: {
  adminId: string | Types.ObjectId;
  action: AdminLogAction;
  target?: {
    type: AdminLogTargetType;
    id?: string | Types.ObjectId;
  };
  details?: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    reason?: string;
  };
  ip?: string;
  userAgent?: string;
}): Promise<AdminLogDocument> {
  return this.create({
    adminId: new Types.ObjectId(data.adminId.toString()),
    action: data.action,
    target: data.target
      ? {
          type: data.target.type,
          id: data.target.id ? new Types.ObjectId(data.target.id.toString()) : undefined,
        }
      : undefined,
    details: data.details,
    ip: data.ip,
    userAgent: data.userAgent,
  });
};

/**
 * Find logs by admin
 */
adminLogSchema.statics.findByAdmin = function (
  adminId: string,
  options: { limit?: number; cursor?: string } = {}
): Promise<AdminLogDocument[]> {
  const { limit = 50, cursor } = options;

  const query: Record<string, unknown> = {
    adminId: new Types.ObjectId(adminId),
  };

  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    } catch {
      // Invalid cursor, ignore
    }
  }

  return this.find(query).sort({ createdAt: -1 }).limit(limit + 1).exec();
};

/**
 * Find logs by target
 */
adminLogSchema.statics.findByTarget = function (
  targetType: AdminLogTargetType,
  targetId: string
): Promise<AdminLogDocument[]> {
  return this.find({
    'target.type': targetType,
    'target.id': new Types.ObjectId(targetId),
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .exec();
};

/**
 * Find logs by action
 */
adminLogSchema.statics.findByAction = function (
  action: AdminLogAction,
  options: { limit?: number; cursor?: string } = {}
): Promise<AdminLogDocument[]> {
  const { limit = 50, cursor } = options;

  const query: Record<string, unknown> = { action };

  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    } catch {
      // Invalid cursor, ignore
    }
  }

  return this.find(query).sort({ createdAt: -1 }).limit(limit + 1).exec();
};

/**
 * Find recent logs
 */
adminLogSchema.statics.findRecent = function (
  options: { limit?: number; startDate?: Date; endDate?: Date } = {}
): Promise<AdminLogDocument[]> {
  const { limit = 100, startDate, endDate } = options;

  const query: Record<string, unknown> = {};

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) (query.createdAt as any).$gte = startDate;
    if (endDate) (query.createdAt as any).$lte = endDate;
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('adminId', 'name email role')
    .exec();
};

// ==================== MODEL EXPORT ====================

export const AdminLog = mongoose.model<AdminLogDocument, AdminLogModel>(
  'AdminLog',
  adminLogSchema
);
