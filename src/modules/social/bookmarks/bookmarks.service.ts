// backend/src/modules/social/bookmarks/bookmarks.service.ts

/**
 * Bookmarks Service
 * Business logic for bookmark management
 */

import { FastifyInstance } from 'fastify';
import { Bookmark, BookmarkFolder } from './bookmarks.model.js';
import { Post } from '../posts/posts.model.js';
import { PostsService } from '../posts/posts.service.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../../shared/errors/error-codes.js';
import { PostWithAuthor, PaginatedResult } from '../posts/posts.types.js';

// ==================== TYPES ====================

interface BookmarkFolderInfo {
  id: string;
  name: string;
  isPrivate: boolean;
  bookmarksCount: number;
  createdAt: Date;
}

interface CreateFolderBody {
  name: string;
  isPrivate?: boolean;
}

// ==================== CONSTANTS ====================

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const MAX_FOLDERS = 20;

// ==================== SERVICE CLASS ====================

export class BookmarksService {
  private postsService: PostsService;

  constructor(private fastify: FastifyInstance) {
    this.postsService = new PostsService(fastify);
  }

  // ==================== BOOKMARK OPERATIONS ====================

  /**
   * Bookmark a post
   */
  async bookmarkPost(postId: string, userId: string, folderId?: string): Promise<void> {
    const post = await Post.findById(postId);
    if (!post || post.status !== 'active') {
      throw AppError.notFound('Post not found', ERROR_CODES.POST_NOT_FOUND);
    }

    // Check if already bookmarked
    const existing = await Bookmark.findOne({ userId, postId });
    if (existing) {
      // Update folder if different
      if (folderId && existing.folderId?.toString() !== folderId) {
        // Decrease old folder count
        if (existing.folderId) {
          await BookmarkFolder.updateOne(
            { _id: existing.folderId },
            { $inc: { bookmarksCount: -1 } }
          );
        }
        // Increase new folder count
        await BookmarkFolder.updateOne(
          { _id: folderId },
          { $inc: { bookmarksCount: 1 } }
        );
        existing.folderId = folderId as any;
        await existing.save();
      }
      return;
    }

    // Validate folder if provided
    if (folderId) {
      const folder = await BookmarkFolder.findOne({ _id: folderId, userId });
      if (!folder) {
        throw AppError.notFound('Folder not found', ERROR_CODES.FOLDER_NOT_FOUND);
      }
    }

    // Create bookmark
    await Bookmark.create({
      userId,
      postId,
      folderId: folderId || undefined,
    });

    // Update post stats
    await Post.incrementStat(postId, 'bookmarksCount', 1);

    // Update folder count
    if (folderId) {
      await BookmarkFolder.updateOne({ _id: folderId }, { $inc: { bookmarksCount: 1 } });
    }
  }

  /**
   * Remove bookmark from a post
   */
  async unbookmarkPost(postId: string, userId: string): Promise<void> {
    const bookmark = await Bookmark.findOne({ userId, postId });
    if (!bookmark) {
      return; // Not bookmarked, just return
    }

    await bookmark.deleteOne();

    // Update post stats
    await Post.incrementStat(postId, 'bookmarksCount', -1);

    // Update folder count
    if (bookmark.folderId) {
      await BookmarkFolder.updateOne(
        { _id: bookmark.folderId },
        { $inc: { bookmarksCount: -1 } }
      );
    }
  }

  /**
   * Get user's bookmarks
   */
  async getBookmarks(
    userId: string,
    options: { limit?: number; cursor?: string; folderId?: string } = {}
  ): Promise<PaginatedResult<PostWithAuthor>> {
    const { limit = DEFAULT_PAGE_SIZE, cursor, folderId } = options;
    const actualLimit = Math.min(limit, MAX_PAGE_SIZE);

    const query: Record<string, any> = { userId };
    if (folderId) {
      query.folderId = folderId;
    }

    if (cursor) {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
      query.createdAt = { $lt: new Date(decoded.createdAt) };
    }

    const bookmarks = await Bookmark.find(query)
      .sort({ createdAt: -1 })
      .limit(actualLimit + 1)
      .populate({
        path: 'postId',
        match: { status: 'active' },
      });

    // Filter out deleted posts
    const validBookmarks = bookmarks.filter((b: any) => b.postId);

    const hasMore = validBookmarks.length > actualLimit;
    const data = hasMore ? validBookmarks.slice(0, actualLimit) : validBookmarks;

    // Format posts
    const formattedData = await Promise.all(
      data.map(async (b: any) => {
        return this.postsService.formatPostWithAuthor(b.postId, userId);
      })
    );

    const lastItem = data[data.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? Buffer.from(JSON.stringify({ createdAt: lastItem.createdAt })).toString('base64url')
        : null;

    return {
      data: formattedData,
      pagination: { hasMore, nextCursor },
    };
  }

  // ==================== FOLDER OPERATIONS ====================

  /**
   * Create a bookmark folder
   */
  async createFolder(body: CreateFolderBody, userId: string): Promise<BookmarkFolderInfo> {
    // Check folder limit
    const folderCount = await BookmarkFolder.countDocuments({ userId });
    if (folderCount >= MAX_FOLDERS) {
      throw AppError.badRequest('Maximum folders reached', ERROR_CODES.MAX_FOLDERS_REACHED);
    }

    // Check for duplicate name
    const existing = await BookmarkFolder.findOne({ userId, name: body.name });
    if (existing) {
      throw AppError.conflict('Folder name already exists', ERROR_CODES.FOLDER_EXISTS);
    }

    const folder = await BookmarkFolder.create({
      userId,
      name: body.name,
      isPrivate: body.isPrivate ?? true,
    });

    return this.formatFolder(folder);
  }

  /**
   * Get user's folders
   */
  async getFolders(userId: string): Promise<BookmarkFolderInfo[]> {
    const folders = await BookmarkFolder.find({ userId }).sort({ createdAt: -1 });
    return folders.map((f) => this.formatFolder(f));
  }

  /**
   * Update a folder
   */
  async updateFolder(
    folderId: string,
    body: Partial<CreateFolderBody>,
    userId: string
  ): Promise<BookmarkFolderInfo> {
    const folder = await BookmarkFolder.findOne({ _id: folderId, userId });
    if (!folder) {
      throw AppError.notFound('Folder not found', ERROR_CODES.FOLDER_NOT_FOUND);
    }

    if (body.name) {
      // Check for duplicate name
      const existing = await BookmarkFolder.findOne({
        userId,
        name: body.name,
        _id: { $ne: folderId },
      });
      if (existing) {
        throw AppError.conflict('Folder name already exists', ERROR_CODES.FOLDER_EXISTS);
      }
      folder.name = body.name;
    }

    if (body.isPrivate !== undefined) {
      folder.isPrivate = body.isPrivate;
    }

    await folder.save();
    return this.formatFolder(folder);
  }

  /**
   * Delete a folder
   */
  async deleteFolder(folderId: string, userId: string): Promise<void> {
    const folder = await BookmarkFolder.findOne({ _id: folderId, userId });
    if (!folder) {
      throw AppError.notFound('Folder not found', ERROR_CODES.FOLDER_NOT_FOUND);
    }

    // Move bookmarks to no folder
    await Bookmark.updateMany({ folderId }, { $unset: { folderId: 1 } });

    await folder.deleteOne();
  }

  // ==================== HELPERS ====================

  private formatFolder(folder: any): BookmarkFolderInfo {
    return {
      id: folder.id,
      name: folder.name,
      isPrivate: folder.isPrivate,
      bookmarksCount: folder.bookmarksCount,
      createdAt: folder.createdAt,
    };
  }
}
