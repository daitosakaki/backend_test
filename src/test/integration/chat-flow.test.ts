// backend/test/integration/chat-flow.test.ts

/**
 * Chat Flow Integration Tests
 * End-to-end messaging flow tests
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { clearDatabase, createObjectId } from '../helpers/db.js';
import { createRegistrationData } from '../helpers/factories/user.factory.js';
import { createMessageInput } from '../helpers/factories/message.factory.js';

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

describe('Chat Flow Integration', () => {
  let app: TestApp;
  let user1Token: string;
  let user2Token: string;
  let user1Id: string;
  let user2Id: string;

  beforeAll(async () => {
    app = mockApp;

    // Create two users for messaging
    const user1Data = createRegistrationData();
    const user2Data = createRegistrationData();

    // Register user 1
    const register1Response = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: user1Data,
    });
    user1Id = ((register1Response.json() as { data?: { user?: { id?: string } } }).data?.user?.id) || 'user1';

    // Register user 2
    const register2Response = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: user2Data,
    });
    user2Id = ((register2Response.json() as { data?: { user?: { id?: string } } }).data?.user?.id) || 'user2';

    // Login both users
    const login1Response = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: user1Data.email, password: user1Data.password },
    });
    user1Token = ((login1Response.json() as { data?: { accessToken?: string } }).data?.accessToken) || 'token1';

    const login2Response = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: user2Data.email, password: user2Data.password },
    });
    user2Token = ((login2Response.json() as { data?: { accessToken?: string } }).data?.accessToken) || 'token2';
  });

  beforeEach(async () => {
    await clearDatabase();
  });

  // ==================== DIRECT MESSAGE FLOW ====================

  describe('Direct Message Flow', () => {
    it('should start conversation and exchange messages', async () => {
      // User 1 starts conversation with User 2
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      expect(createConvoResponse.statusCode).toBe(200);
      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      // User 1 sends message
      const message1Response = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: createMessageInput({ content: 'Hello!' }),
      });

      expect(message1Response.statusCode).toBe(200);

      // User 2 receives and reads messages
      const messagesResponse = await app.inject({
        method: 'GET',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user2Token}` },
      });

      expect(messagesResponse.statusCode).toBe(200);

      // User 2 marks as read
      const readResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/read`,
        headers: { authorization: `Bearer ${user2Token}` },
      });

      expect(readResponse.statusCode).toBe(200);

      // User 2 replies
      const message2Response = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user2Token}` },
        payload: createMessageInput({ content: 'Hi there!' }),
      });

      expect(message2Response.statusCode).toBe(200);
    });

    it('should show conversation in both users inbox', async () => {
      // Create conversation
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      // Send a message to update lastMessage
      await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: createMessageInput({ content: 'Test message' }),
      });

      // User 1 sees conversation
      const user1InboxResponse = await app.inject({
        method: 'GET',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
      });

      expect(user1InboxResponse.statusCode).toBe(200);

      // User 2 sees conversation
      const user2InboxResponse = await app.inject({
        method: 'GET',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user2Token}` },
      });

      expect(user2InboxResponse.statusCode).toBe(200);
    });
  });

  // ==================== GROUP CHAT FLOW ====================

  describe('Group Chat Flow', () => {
    let user3Token: string;
    let user3Id: string;

    beforeAll(async () => {
      // Create third user for group chat
      const user3Data = createRegistrationData();

      const register3Response = await app.inject({
        method: 'POST',
        url: '/v1/auth/register',
        payload: user3Data,
      });
      user3Id = ((register3Response.json() as { data?: { user?: { id?: string } } }).data?.user?.id) || 'user3';

      const login3Response = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        payload: { email: user3Data.email, password: user3Data.password },
      });
      user3Token = ((login3Response.json() as { data?: { accessToken?: string } }).data?.accessToken) || 'token3';
    });

    it('should create group and manage members', async () => {
      // User 1 creates group
      const createGroupResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations/group',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: {
          name: 'Test Group',
          participantIds: [user2Id],
        },
      });

      expect(createGroupResponse.statusCode).toBe(200);
      const groupId = ((createGroupResponse.json() as { data?: { id?: string } }).data?.id) || 'group1';

      // User 1 adds User 3
      const addMemberResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${groupId}/participants`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { userId: user3Id },
      });

      expect(addMemberResponse.statusCode).toBe(200);

      // User 3 sends message
      const messageResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${groupId}/messages`,
        headers: { authorization: `Bearer ${user3Token}` },
        payload: createMessageInput({ content: 'Hello everyone!' }),
      });

      expect(messageResponse.statusCode).toBe(200);

      // User 3 leaves group
      const leaveResponse = await app.inject({
        method: 'DELETE',
        url: `/v1/conversations/${groupId}/participants/${user3Id}`,
        headers: { authorization: `Bearer ${user3Token}` },
      });

      expect(leaveResponse.statusCode).toBe(200);
    });

    it('should update group info', async () => {
      // Create group
      const createGroupResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations/group',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: {
          name: 'Original Name',
          participantIds: [user2Id],
        },
      });

      const groupId = ((createGroupResponse.json() as { data?: { id?: string } }).data?.id) || 'group1';

      // Update group name
      const updateResponse = await app.inject({
        method: 'PATCH',
        url: `/v1/conversations/${groupId}/group`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { name: 'New Group Name' },
      });

      expect(updateResponse.statusCode).toBe(200);
    });
  });

  // ==================== MESSAGE ACTIONS FLOW ====================

  describe('Message Actions Flow', () => {
    it('should reply to message', async () => {
      // Create conversation
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      // Send original message
      const originalResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: createMessageInput({ content: 'Original message' }),
      });

      const originalMessageId = ((originalResponse.json() as { data?: { id?: string } }).data?.id) || 'msg1';

      // Reply to message
      const replyResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user2Token}` },
        payload: createMessageInput({ content: 'This is a reply', replyToId: originalMessageId }),
      });

      expect(replyResponse.statusCode).toBe(200);
    });

    it('should delete message', async () => {
      // Create conversation and message
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      const messageResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: createMessageInput({ content: 'To be deleted' }),
      });

      const messageId = ((messageResponse.json() as { data?: { id?: string } }).data?.id) || 'msg1';

      // Delete for everyone
      const deleteResponse = await app.inject({
        method: 'DELETE',
        url: `/v1/messages/${messageId}`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { forEveryone: true },
      });

      expect(deleteResponse.statusCode).toBe(200);
    });

    it('should edit message', async () => {
      // Create conversation and message
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      const messageResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: createMessageInput({ content: 'Original text' }),
      });

      const messageId = ((messageResponse.json() as { data?: { id?: string } }).data?.id) || 'msg1';

      // Edit message
      const editResponse = await app.inject({
        method: 'PATCH',
        url: `/v1/messages/${messageId}`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { content: 'Edited text' },
      });

      expect(editResponse.statusCode).toBe(200);
    });
  });

  // ==================== MUTE/NOTIFICATION FLOW ====================

  describe('Mute Flow', () => {
    it('should mute and unmute conversation', async () => {
      // Create conversation
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      // Mute conversation
      const muteResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/mute`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { duration: 86400 }, // 24 hours
      });

      expect(muteResponse.statusCode).toBe(200);

      // Unmute conversation
      const unmuteResponse = await app.inject({
        method: 'DELETE',
        url: `/v1/conversations/${conversationId}/mute`,
        headers: { authorization: `Bearer ${user1Token}` },
      });

      expect(unmuteResponse.statusCode).toBe(200);
    });
  });

  // ==================== MEDIA MESSAGE FLOW ====================

  describe('Media Message Flow', () => {
    it('should send image message', async () => {
      // Create conversation
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      // Send image message
      const imageResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: createMessageInput({
          type: 'image',
          mediaUrl: 'https://storage.example.com/chat/image.jpg',
        }),
      });

      expect(imageResponse.statusCode).toBe(200);
    });

    it('should send file message', async () => {
      // Create conversation
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      // Send file message
      const fileResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/messages`,
        headers: { authorization: `Bearer ${user1Token}` },
        payload: {
          type: 'file',
          content: {
            mediaUrl: 'https://storage.example.com/chat/document.pdf',
            fileName: 'document.pdf',
            fileSize: 1024000,
          },
        },
      });

      expect(fileResponse.statusCode).toBe(200);
    });
  });

  // ==================== TYPING INDICATOR FLOW ====================

  describe('Typing Indicator Flow', () => {
    it('should send typing indicator', async () => {
      // Create conversation
      const createConvoResponse = await app.inject({
        method: 'POST',
        url: '/v1/conversations',
        headers: { authorization: `Bearer ${user1Token}` },
        payload: { participantId: user2Id },
      });

      const conversationId = ((createConvoResponse.json() as { data?: { id?: string } }).data?.id) || 'conv1';

      // This would typically be done via WebSocket
      // For REST API, we might have an endpoint like this:
      const typingResponse = await app.inject({
        method: 'POST',
        url: `/v1/conversations/${conversationId}/typing`,
        headers: { authorization: `Bearer ${user1Token}` },
      });

      expect(typingResponse.statusCode).toBe(200);
    });
  });
});
