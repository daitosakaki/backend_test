// backend/src/modules/social/bookmarks/bookmarks.model.ts

/**
 * Bookmark Model
 * Saved posts for users
 */

import mongoose, { Document, Schema, Types, Model } from 'mongoose';

// ==================== INTERFACES ====================

export interface IBookmark {
  userId: Types.ObjectId;
  postId: Types.ObjectId;
  folderId?: Types.ObjectId;
  createdAt: Date;
}

export interface BookmarkDocument extends IBookmark, Document {
  id: string;
}

export interface IBookmarkFolder {
  userId: Types.ObjectId;
  name: string;
  isPrivate: boolean;
  bookmarksCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookmarkFolderDocument extends IBookmarkFolder, Document {
  id: string;
}

// ==================== BOOKMARK SCHEMA ====================

const bookmarkSchema = new Schema<BookmarkDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    postId: {
      type: Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
    },
    folderId: {
      type: Schema.Types.ObjectId,
      ref: 'BookmarkFolder',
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

// Unique constraint: one bookmark per user per post
bookmarkSchema.index({ userId: 1, postId: 1 }, { unique: true });
bookmarkSchema.index({ userId: 1, folderId: 1, createdAt: -1 });
bookmarkSchema.index({ userId: 1, createdAt: -1 });

// ==================== BOOKMARK FOLDER SCHEMA ====================

const bookmarkFolderSchema = new Schema<BookmarkFolderDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      maxlength: 50,
    },
    isPrivate: {
      type: Boolean,
      default: true,
    },
    bookmarksCount: {
      type: Number,
      default: 0,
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

bookmarkFolderSchema.index({ userId: 1, name: 1 }, { unique: true });
bookmarkFolderSchema.index({ userId: 1, createdAt: -1 });

// ==================== STATIC METHODS ====================

bookmarkSchema.statics.findByUser = function (
  userId: string,
  options: { limit?: number; cursor?: string; folderId?: string } = {}
) {
  const { limit = 20, cursor, folderId } = options;

  const query: Record<string, any> = { userId };
  if (folderId) {
    query.folderId = folderId;
  }

  if (cursor) {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    query.createdAt = { $lt: new Date(decoded.createdAt) };
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate({
      path: 'postId',
      populate: {
        path: 'authorId',
        select: 'username displayName avatar isVerified',
      },
    });
};

bookmarkSchema.statics.isBookmarked = async function (
  userId: string,
  postId: string
): Promise<boolean> {
  const bookmark = await this.findOne({ userId, postId });
  return !!bookmark;
};

bookmarkSchema.statics.getBookmarkStates = async function (
  userId: string,
  postIds: string[]
): Promise<Map<string, boolean>> {
  const bookmarks = await this.find({
    userId,
    postId: { $in: postIds },
  });

  const stateMap = new Map<string, boolean>();
  postIds.forEach((id) => stateMap.set(id, false));
  bookmarks.forEach((b: BookmarkDocument) => {
    stateMap.set(b.postId.toString(), true);
  });

  return stateMap;
};

// ==================== MODELS ====================

export const Bookmark = mongoose.model<BookmarkDocument>('Bookmark', bookmarkSchema);
export const BookmarkFolder = mongoose.model<BookmarkFolderDocument>(
  'BookmarkFolder',
  bookmarkFolderSchema
);
