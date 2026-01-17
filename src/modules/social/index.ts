// backend/src/modules/social/index.ts

/**
 * Social Module
 * Aggregates all social sub-modules: posts, feed, interactions, comments, bookmarks, hashtags, trending
 */

import { FastifyPluginAsync } from 'fastify';
import { postsRoutes } from './posts/posts.routes.js';
import { feedRoutes } from './feed/feed.routes.js';
import { interactionsRoutes } from './interactions/interactions.routes.js';
import { commentsRoutes } from './comments/comments.routes.js';
import { bookmarksRoutes } from './bookmarks/bookmarks.routes.js';
import { trendingRoutes } from './trending/trending.routes.js';

// ==================== EXPORTS ====================

// Services
export { PostsService } from './posts/posts.service.js';
export { FeedService } from './feed/feed.service.js';
export { InteractionsService } from './interactions/interactions.service.js';
export { CommentsService } from './comments/comments.service.js';
export { BookmarksService } from './bookmarks/bookmarks.service.js';
export { HashtagsService } from './hashtags/hashtags.service.js';
export { TrendingService } from './trending/trending.service.js';

// Models
export { Post } from './posts/posts.model.js';
export type { PostDocument, IPost, IPostMedia, IPostPoll } from './posts/posts.model.js';
export { Interaction } from './interactions/interactions.model.js';
export type { InteractionDocument, IInteraction } from './interactions/interactions.model.js';
export { Comment } from './comments/comments.model.js';
export type { CommentDocument, IComment } from './comments/comments.model.js';
export { Bookmark, BookmarkFolder } from './bookmarks/bookmarks.model.js';
export type { BookmarkDocument, BookmarkFolderDocument } from './bookmarks/bookmarks.model.js';
export { Hashtag } from './hashtags/hashtags.model.js';
export type { HashtagDocument, IHashtag } from './hashtags/hashtags.model.js';
export { Trend } from './trending/trends.model.js';
export type { TrendDocument, ITrend } from './trending/trends.model.js';

// Types
export * from './posts/posts.types.js';
export * from './feed/feed.types.js';

// ==================== MAIN PLUGIN ====================

export const socialModule: FastifyPluginAsync = async (fastify) => {
  // Register posts routes - /posts
  await fastify.register(postsRoutes, { prefix: '/posts' });

  // Register feed routes - /feed
  await fastify.register(feedRoutes, { prefix: '/feed' });

  // Register interaction routes (post likes query) - /interactions
  await fastify.register(interactionsRoutes, { prefix: '/interactions' });

  // Register comments routes - /posts/:postId/comments and /comments
  await fastify.register(commentsRoutes);

  // Register bookmarks routes - /bookmarks
  await fastify.register(bookmarksRoutes, { prefix: '/bookmarks' });

  // Register trending routes - /trending
  await fastify.register(trendingRoutes, { prefix: '/trending' });

  fastify.log.info('Social module registered');
};

export default socialModule;
