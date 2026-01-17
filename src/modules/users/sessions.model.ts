// backend/src/modules/users/sessions.model.ts

/**
 * Session Model
 * Manages active refresh tokens and user sessions
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

// ==================== INTERFACES ====================

export interface ISession {
  userId: Types.ObjectId;
  deviceId?: string;
  deviceName?: string;
  platform?: 'ios' | 'android' | 'web';
  refreshTokenHash: string;
  ipAddress: string;
  userAgent: string;
  lastActiveAt: Date;
  revokedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

export interface SessionDocument extends ISession, Document {
  id: string;
  isExpired: boolean;
  isRevoked: boolean;
}

// ==================== SCHEMA ====================

const sessionSchema = new Schema<SessionDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    deviceId: String,
    deviceName: {
      type: String,
      maxlength: 100,
    },
    platform: {
      type: String,
      enum: ['ios', 'android', 'web'],
    },
    refreshTokenHash: {
      type: String,
      required: true,
    },
    ipAddress: {
      type: String,
      required: true,
    },
    userAgent: {
      type: String,
      maxlength: 500,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
    revokedAt: Date,
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_: unknown, ret: any) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.refreshTokenHash; // Never expose token hash
        return ret;
      },
    },
  }
);

// ==================== VIRTUALS ====================

sessionSchema.virtual('isExpired').get(function () {
  return this.expiresAt < new Date();
});

sessionSchema.virtual('isRevoked').get(function () {
  return !!this.revokedAt;
});

// ==================== INDEXES ====================

sessionSchema.index({ userId: 1, createdAt: -1 });
sessionSchema.index({ userId: 1, deviceId: 1 });
sessionSchema.index({ refreshTokenHash: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

// ==================== STATIC METHODS ====================

sessionSchema.statics.findByUserId = function (userId: string, includeRevoked = false) {
  const query: Record<string, any> = { userId };
  if (!includeRevoked) {
    query.revokedAt = null;
  }
  return this.find(query).sort({ lastActiveAt: -1 });
};

sessionSchema.statics.findActiveByUserId = function (userId: string) {
  return this.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ lastActiveAt: -1 });
};

sessionSchema.statics.findByTokenHash = function (tokenHash: string) {
  return this.findOne({
    refreshTokenHash: tokenHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });
};

sessionSchema.statics.revokeSession = function (sessionId: string) {
  return this.updateOne({ _id: sessionId }, { $set: { revokedAt: new Date() } });
};

sessionSchema.statics.revokeAllUserSessions = function (userId: string) {
  return this.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};

sessionSchema.statics.revokeAllExcept = function (userId: string, sessionId: string) {
  return this.updateMany(
    { userId, _id: { $ne: sessionId }, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};

sessionSchema.statics.updateActivity = function (sessionId: string, ipAddress?: string) {
  const update: Record<string, any> = { lastActiveAt: new Date() };
  if (ipAddress) {
    update.ipAddress = ipAddress;
  }
  return this.updateOne({ _id: sessionId }, { $set: update });
};

sessionSchema.statics.getActiveSessionCount = function (userId: string) {
  return this.countDocuments({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });
};

sessionSchema.statics.cleanupExpiredSessions = function () {
  return this.deleteMany({
    $or: [
      { expiresAt: { $lt: new Date() } },
      { revokedAt: { $lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }, // 30 days after revocation
    ],
  });
};

// ==================== MODEL ====================

export const Session = mongoose.model<SessionDocument>('Session', sessionSchema);
