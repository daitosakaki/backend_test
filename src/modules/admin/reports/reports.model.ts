// backend/src/modules/admin/reports/reports.model.ts

/**
 * Reports Model
 * Mongoose model for user reports and content moderation
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  IReport,
  ReportStatus,
  ReportReason,
  ReportTargetType,
  ReportAction,
} from '../admin.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface ReportDocument extends Omit<IReport, '_id'>, Document {
  _id: Types.ObjectId;
  resolve(adminId: string, action: ReportAction, notes?: string): Promise<void>;
  dismiss(adminId: string, notes?: string): Promise<void>;
  startReview(): Promise<void>;
}

// ==================== MODEL INTERFACE ====================

export interface ReportModel extends Model<ReportDocument> {
  createReport(data: {
    reporterId: string;
    targetType: ReportTargetType;
    targetId: string;
    targetOwnerId?: string;
    reason: ReportReason;
    description?: string;
    screenshots?: string[];
  }): Promise<ReportDocument>;
  findPending(options?: { limit?: number; cursor?: string }): Promise<ReportDocument[]>;
  findByTarget(
    targetType: ReportTargetType,
    targetId: string
  ): Promise<ReportDocument[]>;
  findByReporter(reporterId: string): Promise<ReportDocument[]>;
  countPending(): Promise<number>;
  getStats(): Promise<{
    pending: number;
    reviewing: number;
    resolved: number;
    dismissed: number;
    byReason: Record<ReportReason, number>;
  }>;
  hasReported(reporterId: string, targetType: ReportTargetType, targetId: string): Promise<boolean>;
}

// ==================== SCHEMA ====================

const reportSchema = new Schema<ReportDocument, ReportModel>(
  {
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    target: {
      type: {
        type: String,
        enum: ['user', 'post', 'comment', 'message', 'listing', 'dating_profile'],
        required: true,
      },
      id: {
        type: Schema.Types.ObjectId,
        required: true,
      },
      ownerId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    },
    reason: {
      type: String,
      enum: [
        'spam',
        'harassment',
        'hate_speech',
        'violence',
        'nudity',
        'misinformation',
        'copyright',
        'impersonation',
        'other',
      ],
      required: true,
      index: true,
    },
    description: {
      type: String,
      maxlength: 1000,
    },
    screenshots: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['pending', 'reviewing', 'resolved', 'dismissed'],
      default: 'pending',
      index: true,
    },
    priority: {
      type: Number,
      default: 1,
      min: 1,
      max: 5,
      index: true,
    },
    resolution: {
      action: {
        type: String,
        enum: ['none', 'warning', 'content_removed', 'user_suspended', 'user_banned'],
      },
      resolvedBy: {
        type: Schema.Types.ObjectId,
        ref: 'AdminUser',
      },
      resolvedAt: {
        type: Date,
      },
      notes: {
        type: String,
        maxlength: 1000,
      },
    },
  },
  {
    timestamps: true,
    collection: 'reports',
  }
);

// ==================== INDEXES ====================

reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ status: 1, priority: -1, createdAt: -1 });
reportSchema.index({ 'target.type': 1, 'target.id': 1 });
reportSchema.index({ reporterId: 1, 'target.type': 1, 'target.id': 1 });

// ==================== PRIORITY CALCULATION ====================

// Calculate priority based on reason severity
const REASON_PRIORITY: Record<ReportReason, number> = {
  violence: 5,
  hate_speech: 5,
  nudity: 4,
  harassment: 4,
  impersonation: 3,
  misinformation: 3,
  copyright: 2,
  spam: 2,
  other: 1,
};

// ==================== INSTANCE METHODS ====================

/**
 * Resolve the report with an action
 */
reportSchema.methods.resolve = async function (
  adminId: string,
  action: ReportAction,
  notes?: string
): Promise<void> {
  this.status = 'resolved';
  this.resolution = {
    action,
    resolvedBy: new Types.ObjectId(adminId),
    resolvedAt: new Date(),
    notes,
  };
  await this.save();
};

/**
 * Dismiss the report
 */
reportSchema.methods.dismiss = async function (
  adminId: string,
  notes?: string
): Promise<void> {
  this.status = 'dismissed';
  this.resolution = {
    action: 'none',
    resolvedBy: new Types.ObjectId(adminId),
    resolvedAt: new Date(),
    notes,
  };
  await this.save();
};

/**
 * Mark report as under review
 */
reportSchema.methods.startReview = async function (): Promise<void> {
  this.status = 'reviewing';
  await this.save();
};

// ==================== STATIC METHODS ====================

/**
 * Create a new report
 */
reportSchema.statics.createReport = async function (data: {
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  targetOwnerId?: string;
  reason: ReportReason;
  description?: string;
  screenshots?: string[];
}): Promise<ReportDocument> {
  // Check if already reported
  const existing = await this.findOne({
    reporterId: new Types.ObjectId(data.reporterId),
    'target.type': data.targetType,
    'target.id': new Types.ObjectId(data.targetId),
    status: { $in: ['pending', 'reviewing'] },
  });

  if (existing) {
    throw new Error('You have already reported this content');
  }

  // Calculate priority based on reason
  const priority = REASON_PRIORITY[data.reason] || 1;

  return this.create({
    reporterId: new Types.ObjectId(data.reporterId),
    target: {
      type: data.targetType,
      id: new Types.ObjectId(data.targetId),
      ownerId: data.targetOwnerId ? new Types.ObjectId(data.targetOwnerId) : undefined,
    },
    reason: data.reason,
    description: data.description,
    screenshots: data.screenshots || [],
    priority,
    status: 'pending',
  });
};

/**
 * Find pending reports
 */
reportSchema.statics.findPending = function (
  options: { limit?: number; cursor?: string } = {}
): Promise<ReportDocument[]> {
  const { limit = 20, cursor } = options;

  const query: Record<string, unknown> = {
    status: { $in: ['pending', 'reviewing'] },
  };

  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query._id = { $lt: new Types.ObjectId(decoded.id) };
    } catch {
      // Invalid cursor, ignore
    }
  }

  return this.find(query)
    .sort({ priority: -1, createdAt: 1 })
    .limit(limit + 1)
    .populate('reporterId', 'username displayName avatar')
    .exec();
};

/**
 * Find reports by target
 */
reportSchema.statics.findByTarget = function (
  targetType: ReportTargetType,
  targetId: string
): Promise<ReportDocument[]> {
  return this.find({
    'target.type': targetType,
    'target.id': new Types.ObjectId(targetId),
  })
    .sort({ createdAt: -1 })
    .populate('reporterId', 'username displayName')
    .exec();
};

/**
 * Find reports by reporter
 */
reportSchema.statics.findByReporter = function (
  reporterId: string
): Promise<ReportDocument[]> {
  return this.find({
    reporterId: new Types.ObjectId(reporterId),
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .exec();
};

/**
 * Count pending reports
 */
reportSchema.statics.countPending = function (): Promise<number> {
  return this.countDocuments({ status: { $in: ['pending', 'reviewing'] } });
};

/**
 * Get report statistics
 */
reportSchema.statics.getStats = async function (): Promise<{
  pending: number;
  reviewing: number;
  resolved: number;
  dismissed: number;
  byReason: Record<ReportReason, number>;
}> {
  const [statusCounts, reasonCounts] = await Promise.all([
    this.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    this.aggregate([
      { $match: { status: { $in: ['pending', 'reviewing'] } } },
      { $group: { _id: '$reason', count: { $sum: 1 } } },
    ]),
  ]);

  const stats = {
    pending: 0,
    reviewing: 0,
    resolved: 0,
    dismissed: 0,
    byReason: {} as Record<ReportReason, number>,
  };

  for (const item of statusCounts) {
    if (item._id in stats) {
      (stats as any)[item._id] = item.count;
    }
  }

  for (const item of reasonCounts) {
    stats.byReason[item._id as ReportReason] = item.count;
  }

  return stats;
};

/**
 * Check if user has already reported target
 */
reportSchema.statics.hasReported = async function (
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string
): Promise<boolean> {
  const count = await this.countDocuments({
    reporterId: new Types.ObjectId(reporterId),
    'target.type': targetType,
    'target.id': new Types.ObjectId(targetId),
  });
  return count > 0;
};

// ==================== MODEL EXPORT ====================

export const Report = mongoose.model<ReportDocument, ReportModel>('Report', reportSchema);
