// backend/src/modules/messaging/messages/messages.model.ts

/**
 * Message Mongoose Model
 * E2EE encrypted messages
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  IMessage,
  MessageType,
  EncryptedContent,
  MessageMedia,
  MessageStatus,
  SystemEvent,
  SystemEventType,
} from '../messaging.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface MessageDocument extends Omit<IMessage, '_id'>, Document {
  _id: Types.ObjectId;

  // Instance methods
  isDeletedFor(userId: string | Types.ObjectId): boolean;
  deleteFor(userId: string | Types.ObjectId): Promise<void>;
  markDeliveredTo(userId: string | Types.ObjectId): Promise<boolean>;
  markReadBy(userId: string | Types.ObjectId): Promise<boolean>;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface MessageModel extends Model<MessageDocument> {
  findByConversation(
    conversationId: string | Types.ObjectId,
    options?: {
      userId?: string | Types.ObjectId;
      limit?: number;
      cursor?: string;
      before?: Date;
      after?: Date;
    }
  ): Promise<MessageDocument[]>;

  getUndeliveredMessages(
    conversationId: string | Types.ObjectId,
    userId: string | Types.ObjectId
  ): Promise<MessageDocument[]>;

  markManyDelivered(
    messageIds: (string | Types.ObjectId)[],
    userId: string | Types.ObjectId
  ): Promise<void>;

  markManyRead(
    conversationId: string | Types.ObjectId,
    userId: string | Types.ObjectId,
    upToMessageId: string | Types.ObjectId
  ): Promise<void>;
}

// ==================== SUB-SCHEMAS ====================

const encryptedContentSchema = new Schema<EncryptedContent>(
  {
    content: {
      type: String,
      required: true,
    },
    nonce: {
      type: String,
      required: true,
    },
    algorithm: {
      type: String,
      default: 'x25519-aes256gcm',
    },
  },
  { _id: false }
);

const mediaSchema = new Schema<MessageMedia>(
  {
    url: {
      type: String,
      required: true,
    },
    thumbnailUrl: String,
    mimeType: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
    width: Number,
    height: Number,
    duration: Number,
    fileName: String,
  },
  { _id: false }
);

const deliveryStatusSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    at: {
      type: Date,
      required: true,
    },
  },
  { _id: false }
);

const messageStatusSchema = new Schema<MessageStatus>(
  {
    sent: {
      type: Date,
      default: Date.now,
    },
    delivered: [deliveryStatusSchema],
    read: [deliveryStatusSchema],
  },
  { _id: false }
);

const systemEventSchema = new Schema<SystemEvent>(
  {
    type: {
      type: String,
      enum: ['created', 'user_joined', 'user_left', 'renamed'] as SystemEventType[],
    },
    data: Schema.Types.Mixed,
  },
  { _id: false }
);

// ==================== MAIN SCHEMA ====================

const messageSchema = new Schema<MessageDocument, MessageModel>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'voice', 'file', 'system'] as MessageType[],
      default: 'text',
      required: true,
    },
    encrypted: {
      type: encryptedContentSchema,
      required: true,
    },
    media: mediaSchema,
    replyTo: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
    },
    status: {
      type: messageStatusSchema,
      default: () => ({
        sent: new Date(),
        delivered: [],
        read: [],
      }),
    },
    deletedFor: [{
      type: Schema.Types.ObjectId,
      ref: 'User',
    }],
    systemEvent: systemEventSchema,
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      virtuals: true,
      transform: (_: unknown, ret: any) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// ==================== INDEXES ====================

// Message history (primary query)
messageSchema.index({ conversationId: 1, createdAt: -1 });

// Cursor pagination
messageSchema.index({ conversationId: 1, _id: -1 });

// Sender's messages
messageSchema.index({ senderId: 1, createdAt: -1 });

// Undelivered messages lookup
messageSchema.index(
  { conversationId: 1, 'status.delivered.userId': 1 },
  { sparse: true }
);

// ==================== INSTANCE METHODS ====================

messageSchema.methods.isDeletedFor = function (
  userId: string | Types.ObjectId
): boolean {
  const userIdStr = userId.toString();
  return this.deletedFor.some(
    (id: Types.ObjectId) => id.toString() === userIdStr
  );
};

messageSchema.methods.deleteFor = async function (
  userId: string | Types.ObjectId
): Promise<void> {
  const userObjectId = new Types.ObjectId(userId.toString());

  if (!this.deletedFor.some((id: Types.ObjectId) => id.equals(userObjectId))) {
    this.deletedFor.push(userObjectId);
    await this.save();
  }
};

messageSchema.methods.markDeliveredTo = async function (
  userId: string | Types.ObjectId
): Promise<boolean> {
  const userIdStr = userId.toString();

  // Check if already delivered
  const alreadyDelivered = this.status.delivered.some(
    (d: { userId: Types.ObjectId }) => d.userId.toString() === userIdStr
  );

  if (alreadyDelivered) {
    return false;
  }

  // Add delivery status
  await Message.updateOne(
    { _id: this._id },
    {
      $push: {
        'status.delivered': {
          userId: new Types.ObjectId(userIdStr),
          at: new Date(),
        },
      },
    }
  );

  return true;
};

messageSchema.methods.markReadBy = async function (
  userId: string | Types.ObjectId
): Promise<boolean> {
  const userIdStr = userId.toString();

  // Check if already read
  const alreadyRead = this.status.read.some(
    (r: { userId: Types.ObjectId }) => r.userId.toString() === userIdStr
  );

  if (alreadyRead) {
    return false;
  }

  const now = new Date();

  // Add read status (and delivered if not already)
  await Message.updateOne(
    { _id: this._id },
    {
      $push: {
        'status.read': {
          userId: new Types.ObjectId(userIdStr),
          at: now,
        },
      },
      $addToSet: {
        'status.delivered': {
          userId: new Types.ObjectId(userIdStr),
          at: now,
        },
      },
    }
  );

  return true;
};

// ==================== STATIC METHODS ====================

messageSchema.statics.findByConversation = async function (
  conversationId: string | Types.ObjectId,
  options: {
    userId?: string | Types.ObjectId;
    limit?: number;
    cursor?: string;
    before?: Date;
    after?: Date;
  } = {}
): Promise<MessageDocument[]> {
  const { userId, limit = 50, cursor, before, after } = options;
  const convObjectId = new Types.ObjectId(conversationId.toString());

  const query: Record<string, unknown> = {
    conversationId: convObjectId,
  };

  // Exclude deleted for user
  if (userId) {
    query.deletedFor = { $ne: new Types.ObjectId(userId.toString()) };
  }

  // Time filters
  if (before) {
    query.createdAt = { ...((query.createdAt as object) || {}), $lt: before };
  }
  if (after) {
    query.createdAt = { ...((query.createdAt as object) || {}), $gt: after };
  }

  // Cursor pagination
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query._id = { $lt: new Types.ObjectId(decoded.id) };
    } catch {
      // Invalid cursor, ignore
    }
  }

  return this.find(query)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .exec();
};

messageSchema.statics.getUndeliveredMessages = async function (
  conversationId: string | Types.ObjectId,
  userId: string | Types.ObjectId
): Promise<MessageDocument[]> {
  const convObjectId = new Types.ObjectId(conversationId.toString());
  const userObjectId = new Types.ObjectId(userId.toString());

  return this.find({
    conversationId: convObjectId,
    senderId: { $ne: userObjectId },
    'status.delivered.userId': { $ne: userObjectId },
    deletedFor: { $ne: userObjectId },
  })
    .sort({ createdAt: 1 })
    .limit(100)
    .exec();
};

messageSchema.statics.markManyDelivered = async function (
  messageIds: (string | Types.ObjectId)[],
  userId: string | Types.ObjectId
): Promise<void> {
  const userObjectId = new Types.ObjectId(userId.toString());
  const objectIds = messageIds.map((id) => new Types.ObjectId(id.toString()));

  await this.updateMany(
    {
      _id: { $in: objectIds },
      'status.delivered.userId': { $ne: userObjectId },
    },
    {
      $push: {
        'status.delivered': {
          userId: userObjectId,
          at: new Date(),
        },
      },
    }
  );
};

messageSchema.statics.markManyRead = async function (
  conversationId: string | Types.ObjectId,
  userId: string | Types.ObjectId,
  upToMessageId: string | Types.ObjectId
): Promise<void> {
  const convObjectId = new Types.ObjectId(conversationId.toString());
  const userObjectId = new Types.ObjectId(userId.toString());
  const messageObjectId = new Types.ObjectId(upToMessageId.toString());

  const now = new Date();

  await this.updateMany(
    {
      conversationId: convObjectId,
      _id: { $lte: messageObjectId },
      senderId: { $ne: userObjectId },
      'status.read.userId': { $ne: userObjectId },
    },
    {
      $push: {
        'status.read': {
          userId: userObjectId,
          at: now,
        },
      },
      $addToSet: {
        'status.delivered': {
          userId: userObjectId,
          at: now,
        },
      },
    }
  );
};

// ==================== MODEL ====================

export const Message = mongoose.model<MessageDocument, MessageModel>(
  'Message',
  messageSchema
);
