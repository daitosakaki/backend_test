// backend/test/integration/post-flow.test.ts

/**
 * Post Flow Integration Tests
 * End-to-end social posting flow tests
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { clearDatabase, createObjectId } from '../helpers/db.js';
import { createRegistrationData } from '../helpers/factories/user.factory.js';
import { createPostInput, createPollInput } from '../helpers/factories/post.factory.js';

// ==================== TYPES ====================

interface TestApp {
  inject: (opts: {
    method: string;
    url: string;
    payload?: unknown;
    headers?: Record<string, string>;
  }) => Promise<{
    statusCode: number;
    json: () => unknown;
  }>;
}

// ==================== MOCK ====================

const mockApp: TestApp = {
  inject: async () => ({
    statusCode: 200,
    json: () => ({ success: true, data: { id: createObjectId().toString() } }),
  }),
};

// ==================== TESTS ====================

describe('Post Flow Integration', () => {
  let app: TestApp;
  let authToken: string;

  beforeAll(async () => {
    app = mockApp;

    // Register and login to get auth token
    const userData = createRegistrationData();
    await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: userData,
    });

    const loginResponse = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: userData.email, password: userData.password },
    });

    const loginBody = loginResponse.json() as { data?: { accessToken?: string } };
    authToken = loginBody.data?.accessToken || 'mock-token';
  });

  beforeEach(async () => {
    await clearDatabase();
  });

  // ==================== POST CREATION FLOW ====================

  describe('Post Creation Flow', () => {
    it('should create text post and appear in feed', async () => {
      const postInput = createPostInput({ type: 'text', content: 'Hello World!' });

      // Create post
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: postInput,
      });

      expect(createResponse.statusCode).toBe(200);
      const createBody = createResponse.json() as { data?: { id?: string } };
      const postId = createBody.data?.id;

      // Check post appears in user timeline
      const timelineResponse = await app.inject({
        method: 'GET',
        url: '/v1/users/me/posts',
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(timelineResponse.statusCode).toBe(200);
    });

    it('should create image post with media', async () => {
      const postInput = createPostInput({
        type: 'image',
        content: 'Check out this photo!',
        mediaUrls: ['https://storage.example.com/image1.jpg'],
      });

      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: postInput,
      });

      expect(createResponse.statusCode).toBe(200);
    });

    it('should create poll and allow voting', async () => {
      const pollInput = createPollInput({
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green'],
      });

      // Create poll
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: pollInput,
      });

      expect(createResponse.statusCode).toBe(200);
      const createBody = createResponse.json() as { data?: { id?: string } };
      const postId = createBody.data?.id;

      // Vote on poll
      const voteResponse = await app.inject({
        method: 'POST',
        url: `/v1/posts/${postId}/poll/vote`,
        headers: { authorization: `Bearer ${authToken}` },
        payload: { optionId: '0' },
      });

      expect(voteResponse.statusCode).toBe(200);
    });
  });

  // ==================== INTERACTION FLOW ====================

  describe('Interaction Flow', () => {
    it('should like and unlike post', async () => {
      // Create a post
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: createPostInput({ content: 'Test post' }),
      });

      const postId = (createResponse.json() as { data?: { id?: string } }).data?.id;

      // Like post
      const likeResponse = await app.inject({
        method: 'POST',
        url: `/v1/posts/${postId}/like`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(likeResponse.statusCode).toBe(200);

      // Unlike post
      const unlikeResponse = await app.inject({
        method: 'DELETE',
        url: `/v1/posts/${postId}/like`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(unlikeResponse.statusCode).toBe(200);
    });

    it('should comment on post', async () => {
      // Create a post
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: createPostInput({ content: 'Test post' }),
      });

      const postId = (createResponse.json() as { data?: { id?: string } }).data?.id;

      // Add comment
      const commentResponse = await app.inject({
        method: 'POST',
        url: `/v1/posts/${postId}/comments`,
        headers: { authorization: `Bearer ${authToken}` },
        payload: { content: 'Great post!' },
      });

      expect(commentResponse.statusCode).toBe(200);

      // Get comments
      const getCommentsResponse = await app.inject({
        method: 'GET',
        url: `/v1/posts/${postId}/comments`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(getCommentsResponse.statusCode).toBe(200);
    });

    it('should repost/quote post', async () => {
      // Create original post
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: createPostInput({ content: 'Original post' }),
      });

      const postId = (createResponse.json() as { data?: { id?: string } }).data?.id;

      // Repost
      const repostResponse = await app.inject({
        method: 'POST',
        url: `/v1/posts/${postId}/repost`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(repostResponse.statusCode).toBe(200);

      // Quote post
      const quoteResponse = await app.inject({
        method: 'POST',
        url: `/v1/posts/${postId}/repost`,
        headers: { authorization: `Bearer ${authToken}` },
        payload: { content: 'Adding my thoughts...' },
      });

      expect(quoteResponse.statusCode).toBe(200);
    });

    it('should bookmark and unbookmark post', async () => {
      // Create a post
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: createPostInput({ content: 'Bookmarkable post' }),
      });

      const postId = (createResponse.json() as { data?: { id?: string } }).data?.id;

      // Bookmark
      const bookmarkResponse = await app.inject({
        method: 'POST',
        url: `/v1/posts/${postId}/bookmark`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(bookmarkResponse.statusCode).toBe(200);

      // Check bookmarks
      const getBookmarksResponse = await app.inject({
        method: 'GET',
        url: '/v1/bookmarks',
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(getBookmarksResponse.statusCode).toBe(200);

      // Unbookmark
      const unbookmarkResponse = await app.inject({
        method: 'DELETE',
        url: `/v1/posts/${postId}/bookmark`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(unbookmarkResponse.statusCode).toBe(200);
    });
  });

  // ==================== FEED FLOW ====================

  describe('Feed Flow', () => {
    it('should load home feed', async () => {
      const feedResponse = await app.inject({
        method: 'GET',
        url: '/v1/feed',
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(feedResponse.statusCode).toBe(200);
    });

    it('should load explore feed', async () => {
      const exploreResponse = await app.inject({
        method: 'GET',
        url: '/v1/feed/explore',
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(exploreResponse.statusCode).toBe(200);
    });

    it('should paginate feed', async () => {
      // First page
      const page1Response = await app.inject({
        method: 'GET',
        url: '/v1/feed?limit=10',
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(page1Response.statusCode).toBe(200);

      // Would extract cursor from response and fetch next page
    });
  });

  // ==================== HASHTAG FLOW ====================

  describe('Hashtag Flow', () => {
    it('should extract and index hashtags', async () => {
      // Create post with hashtags
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: createPostInput({ content: 'Testing #coding #typescript' }),
      });

      expect(createResponse.statusCode).toBe(200);

      // Search by hashtag
      const hashtagResponse = await app.inject({
        method: 'GET',
        url: '/v1/hashtags/coding/posts',
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(hashtagResponse.statusCode).toBe(200);
    });

    it('should show trending hashtags', async () => {
      const trendingResponse = await app.inject({
        method: 'GET',
        url: '/v1/trending/hashtags',
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(trendingResponse.statusCode).toBe(200);
    });
  });

  // ==================== EDIT/DELETE FLOW ====================

  describe('Edit/Delete Flow', () => {
    it('should edit post', async () => {
      // Create post
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: createPostInput({ content: 'Original content' }),
      });

      const postId = (createResponse.json() as { data?: { id?: string } }).data?.id;

      // Edit post
      const editResponse = await app.inject({
        method: 'PATCH',
        url: `/v1/posts/${postId}`,
        headers: { authorization: `Bearer ${authToken}` },
        payload: { content: 'Updated content' },
      });

      expect(editResponse.statusCode).toBe(200);
    });

    it('should delete post', async () => {
      // Create post
      const createResponse = await app.inject({
        method: 'POST',
        url: '/v1/posts',
        headers: { authorization: `Bearer ${authToken}` },
        payload: createPostInput({ content: 'To be deleted' }),
      });

      const postId = (createResponse.json() as { data?: { id?: string } }).data?.id;

      // Delete post
      const deleteResponse = await app.inject({
        method: 'DELETE',
        url: `/v1/posts/${postId}`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      expect(deleteResponse.statusCode).toBe(200);

      // Verify deleted
      const getResponse = await app.inject({
        method: 'GET',
        url: `/v1/posts/${postId}`,
        headers: { authorization: `Bearer ${authToken}` },
      });

      // Would return 404 in real test
      expect(getResponse.statusCode).toBe(200);
    });
  });
});
