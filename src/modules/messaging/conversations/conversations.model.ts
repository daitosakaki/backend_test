// backend/src/modules/messaging/conversations/conversations.model.ts

/**
 * Conversation Mongoose Model
 * Direct and group chat conversations
 */

import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  IConversation,
  ConversationType,
  ConversationParticipant,
  ConversationGroup,
  ConversationRelatedTo,
  ConversationLastMessage,
  ConversationStatus,
  MessageType,
  ParticipantRole,
} from '../messaging.types.js';

// ==================== DOCUMENT INTERFACE ====================

export interface ConversationDocument extends Omit<IConversation, '_id'>, Document {
  _id: Types.ObjectId;

  // Instance methods
  isParticipant(userId: string | Types.ObjectId): boolean;
  getParticipant(userId: string | Types.ObjectId): ConversationParticipant | undefined;
  getOtherParticipants(userId: string | Types.ObjectId): ConversationParticipant[];
  incrementUnreadFor(excludeUserId: string | Types.ObjectId): Promise<void>;
  markReadFor(userId: string | Types.ObjectId, messageId: Types.ObjectId): Promise<void>;
}

// ==================== STATIC METHODS INTERFACE ====================

export interface ConversationModel extends Model<ConversationDocument> {
  findByParticipant(
    userId: string | Types.ObjectId,
    options?: {
      archived?: boolean;
      limit?: number;
      cursor?: string;
    }
  ): Promise<ConversationDocument[]>;

  findDirectConversation(
    userId1: string | Types.ObjectId,
    userId2: string | Types.ObjectId
  ): Promise<ConversationDocument | null>;

  findOrCreateDirect(
    userId1: string | Types.ObjectId,
    userId2: string | Types.ObjectId
  ): Promise<ConversationDocument>;
}

// ==================== SUB-SCHEMAS ====================

const participantSchema = new Schema<ConversationParticipant>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['member', 'admin'] as ParticipantRole[],
      default: 'member',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastReadAt: Date,
    lastReadMessageId: Schema.Types.ObjectId,
    unreadCount: {
      type: Number,
      default: 0,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    isMuted: {
      type: Boolean,
      default: false,
    },
    mutedUntil: Date,
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const groupSchema = new Schema<ConversationGroup>(
  {
    name: {
      type: String,
      maxlength: 100,
    },
    avatar: String,
    description: {
      type: String,
      maxlength: 500,
    },
  },
  { _id: false }
);

const relatedToSchema = new Schema<ConversationRelatedTo>(
  {
    type: {
      type: String,
      enum: ['listing', 'match'],
    },
    id: Schema.Types.ObjectId,
  },
  { _id: false }
);

const lastMessageSchema = new Schema<ConversationLastMessage>(
  {
    messageId: Schema.Types.ObjectId,
    senderId: Schema.Types.ObjectId,
    preview: String,
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'voice', 'file', 'system'] as MessageType[],
    },
    sentAt: Date,
  },
  { _id: false }
);

// ==================== MAIN SCHEMA ====================

const conversationSchema = new Schema<ConversationDocument, ConversationModel>(
  {
    type: {
      type: String,
      enum: ['direct', 'group', 'listing', 'dating'] as ConversationType[],
      default: 'direct',
      required: true,
    },
    participants: {
      type: [participantSchema],
      required: true,
      validate: {
        validator: function (v: ConversationParticipant[]) {
          return v && v.length >= 2;
        },
        message: 'Conversation must have at least 2 participants',
      },
    },
    group: groupSchema,
    relatedTo: relatedToSchema,
    lastMessage: lastMessageSchema,
    messagesCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['active', 'deleted'] as ConversationStatus[],
      default: 'active',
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
        return ret;
      },
    },
  }
);

// ==================== INDEXES ====================

// User's conversations (primary query)
conversationSchema.index(
  { 'participants.userId': 1, updatedAt: -1 }
);

// User's non-deleted conversations
conversationSchema.index(
  { 'participants.userId': 1, 'participants.isDeleted': 1, updatedAt: -1 }
);

// Related entity lookup
conversationSchema.index(
  { 'relatedTo.type': 1, 'relatedTo.id': 1 }
);

// Direct conversation lookup (for finding existing)
conversationSchema.index(
  { type: 1, 'participants.userId': 1 },
  { partialFilterExpression: { type: 'direct' } }
);

// ==================== INSTANCE METHODS ====================

conversationSchema.methods.isParticipant = function (
  userId: string | Types.ObjectId
): boolean {
  const userIdStr = userId.toString();
  return this.participants.some(
    (p: ConversationParticipant) => p.userId.toString() === userIdStr && !p.isDeleted
  );
};

conversationSchema.methods.getParticipant = function (
  userId: string | Types.ObjectId
): ConversationParticipant | undefined {
  const userIdStr = userId.toString();
  return this.participants.find(
    (p: ConversationParticipant) => p.userId.toString() === userIdStr
  );
};

conversationSchema.methods.getOtherParticipants = function (
  userId: string | Types.ObjectId
): ConversationParticipant[] {
  const userIdStr = userId.toString();
  return this.participants.filter(
    (p: ConversationParticipant) => p.userId.toString() !== userIdStr && !p.isDeleted
  );
};

conversationSchema.methods.incrementUnreadFor = async function (
  excludeUserId: string | Types.ObjectId
): Promise<void> {
  const excludeIdStr = excludeUserId.toString();

  await Conversation.updateOne(
    { _id: this._id },
    {
      $inc: {
        'participants.$[elem].unreadCount': 1,
      },
    },
    {
      arrayFilters: [
        {
          'elem.userId': { $ne: new Types.ObjectId(excludeIdStr) },
          'elem.isDeleted': false,
        },
      ],
    }
  );
};

conversationSchema.methods.markReadFor = async function (
  userId: string | Types.ObjectId,
  messageId: Types.ObjectId
): Promise<void> {
  await Conversation.updateOne(
    { _id: this._id, 'participants.userId': new Types.ObjectId(userId.toString()) },
    {
      $set: {
        'participants.$.unreadCount': 0,
        'participants.$.lastReadAt': new Date(),
        'participants.$.lastReadMessageId': messageId,
      },
    }
  );
};

// ==================== STATIC METHODS ====================

conversationSchema.statics.findByParticipant = async function (
  userId: string | Types.ObjectId,
  options: {
    archived?: boolean;
    limit?: number;
    cursor?: string;
  } = {}
): Promise<ConversationDocument[]> {
  const { archived = false, limit = 20, cursor } = options;
  const userObjectId = new Types.ObjectId(userId.toString());

  const query: Record<string, unknown> = {
    'participants.userId': userObjectId,
    'participants.isDeleted': false,
    status: 'active',
  };

  // Filter by archived status
  if (archived) {
    query['participants.isArchived'] = true;
  } else {
    query['participants.isArchived'] = { $ne: true };
  }

  // Cursor pagination
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.updatedAt = { $lt: new Date(decoded.updatedAt) };
    } catch {
      // Invalid cursor, ignore
    }
  }

  return this.find(query)
    .sort({ updatedAt: -1 })
    .limit(limit + 1)
    .exec();
};

conversationSchema.statics.findDirectConversation = async function (
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId
): Promise<ConversationDocument | null> {
  return this.findOne({
    type: 'direct',
    status: 'active',
    'participants.userId': {
      $all: [
        new Types.ObjectId(userId1.toString()),
        new Types.ObjectId(userId2.toString()),
      ],
    },
    participants: { $size: 2 },
  });
};

conversationSchema.statics.findOrCreateDirect = async function (
  userId1: string | Types.ObjectId,
  userId2: string | Types.ObjectId
): Promise<ConversationDocument> {
  // Try to find existing
  let conversation = await this.findDirectConversation(userId1, userId2);

  if (conversation) {
    // Restore if deleted for either user
    let needsUpdate = false;
    conversation.participants.forEach((p: ConversationParticipant) => {
      if (p.isDeleted) {
        p.isDeleted = false;
        needsUpdate = true;
      }
    });

    if (needsUpdate) {
      await conversation.save();
    }

    return conversation;
  }

  // Create new
  conversation = await this.create({
    type: 'direct',
    participants: [
      { userId: new Types.ObjectId(userId1.toString()), role: 'member' },
      { userId: new Types.ObjectId(userId2.toString()), role: 'member' },
    ],
  });

  return conversation;
};

// ==================== MODEL ====================

export const Conversation = mongoose.model<ConversationDocument, ConversationModel>(
  'Conversation',
  conversationSchema
);
