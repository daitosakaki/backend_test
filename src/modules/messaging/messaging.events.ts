// backend/src/modules/messaging/messaging.events.ts

/**
 * Messaging WebSocket Event Types
 * Client <-> Server event definitions
 */

import {
  EncryptedContent,
  MessageMedia,
  MessageType,
  ConversationType,
} from './messaging.types.js';

// ==================== CLIENT -> SERVER EVENTS ====================

/**
 * Events sent from client to server
 */
export interface ClientToServerEvents {
  // Authentication
  authenticate: (data: AuthenticateEvent) => void;

  // Messaging
  'message:send': (data: MessageSendEvent, callback?: (response: MessageSentResponse) => void) => void;
  'message:delivered': (data: MessageDeliveredEvent) => void;
  'message:read': (data: MessageReadEvent) => void;

  // Typing
  'typing:start': (data: TypingEvent) => void;
  'typing:stop': (data: TypingEvent) => void;

  // Conversation
  'conversation:join': (data: ConversationJoinEvent) => void;
  'conversation:leave': (data: ConversationLeaveEvent) => void;

  // Presence
  'presence:update': (data: PresenceUpdateEvent) => void;

  // Keys (E2EE)
  'keys:get': (data: KeysGetEvent) => void;

  // Heartbeat
  ping: () => void;
}

// ==================== SERVER -> CLIENT EVENTS ====================

/**
 * Events sent from server to client
 */
export interface ServerToClientEvents {
  // Authentication
  authenticated: (data: AuthenticatedEvent) => void;

  // Errors
  error: (data: ErrorEvent) => void;

  // Messages
  'message:new': (data: MessageNewEvent) => void;
  'message:sent': (data: MessageSentEvent) => void;
  'message:delivered': (data: MessageDeliveredNotifyEvent) => void;
  'message:read': (data: MessageReadNotifyEvent) => void;

  // Typing
  'typing:update': (data: TypingUpdateEvent) => void;

  // Presence
  'presence:update': (data: PresenceUpdateNotifyEvent) => void;

  // Keys
  'keys:response': (data: KeysResponseEvent) => void;

  // Conversation
  'conversation:updated': (data: ConversationUpdatedEvent) => void;
  'conversation:created': (data: ConversationCreatedEvent) => void;

  // Heartbeat
  pong: (data: PongEvent) => void;
}

// ==================== INTER-SERVER EVENTS ====================

/**
 * Events between server instances (via Redis adapter)
 */
export interface InterServerEvents {
  // Used for multi-instance coordination
}

// ==================== SOCKET DATA ====================

/**
 * Data attached to authenticated sockets
 */
export interface SocketData {
  userId: string;
  deviceId?: string;
  connectedAt: Date;
}

// ==================== CLIENT -> SERVER EVENT PAYLOADS ====================

export interface AuthenticateEvent {
  token: string;
}

export interface MessageSendEvent {
  conversationId: string;
  type: MessageType;
  encrypted: EncryptedContent;
  media?: MessageMedia;
  replyTo?: string;
  tempId?: string;
}

export interface MessageDeliveredEvent {
  messageId: string;
}

export interface MessageReadEvent {
  conversationId: string;
  messageId: string;
}

export interface TypingEvent {
  conversationId: string;
}

export interface ConversationJoinEvent {
  conversationId: string;
}

export interface ConversationLeaveEvent {
  conversationId: string;
}

export interface PresenceUpdateEvent {
  status: 'online' | 'away' | 'offline';
}

export interface KeysGetEvent {
  userId: string;
}

// ==================== SERVER -> CLIENT EVENT PAYLOADS ====================

export interface AuthenticatedEvent {
  userId: string;
  sessionId: string;
  connectedAt: string;
}

export interface ErrorEvent {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

export type ErrorCode =
  | 'AUTH_FAILED'
  | 'AUTH_REQUIRED'
  | 'RATE_LIMITED'
  | 'INVALID_DATA'
  | 'NOT_PARTICIPANT'
  | 'USER_BLOCKED'
  | 'CONVERSATION_NOT_FOUND'
  | 'MESSAGE_NOT_FOUND'
  | 'INTERNAL_ERROR';

export interface MessageNewEvent {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  encrypted: EncryptedContent;
  media?: MessageMedia;
  replyTo?: string;
  senderPublicKey?: string;
  createdAt: string;
}

export interface MessageSentEvent {
  tempId?: string;
  messageId: string;
  conversationId: string;
  sentAt: string;
}

export interface MessageSentResponse {
  success: boolean;
  messageId?: string;
  sentAt?: string;
  error?: string;
}

export interface MessageDeliveredNotifyEvent {
  messageId: string;
  conversationId: string;
  deliveredTo: string;
  deliveredAt: string;
}

export interface MessageReadNotifyEvent {
  conversationId: string;
  messageId: string;
  readBy: string;
  readAt: string;
}

export interface TypingUpdateEvent {
  conversationId: string;
  userId: string;
  isTyping: boolean;
  timestamp: string;
}

export interface PresenceUpdateNotifyEvent {
  userId: string;
  status: 'online' | 'away' | 'offline';
  lastSeenAt?: string;
}

export interface KeysResponseEvent {
  userId: string;
  keys: Array<{
    publicKey: string;
    deviceId: string;
    deviceName?: string;
    isActive: boolean;
  }>;
}

export interface ConversationUpdatedEvent {
  conversationId: string;
  lastMessage?: {
    id: string;
    senderId: string;
    preview: string;
    type: MessageType;
    sentAt: string;
  };
  unreadCount: number;
  updatedAt: string;
}

export interface ConversationCreatedEvent {
  id: string;
  type: ConversationType;
  participants: Array<{
    id: string;
    username: string;
    displayName: string;
    avatar?: string;
  }>;
  createdAt: string;
}

export interface PongEvent {
  timestamp: string;
}

// ==================== RATE LIMITS ====================

export const WS_RATE_LIMITS = {
  'message:send': { max: 60, window: 60000 }, // 60/min
  'typing:start': { max: 20, window: 60000 }, // 20/min
  'keys:get': { max: 30, window: 60000 }, // 30/min
  'presence:update': { max: 10, window: 60000 }, // 10/min
} as const;

// ==================== ROOM PREFIXES ====================

export const ROOM_PREFIXES = {
  USER: 'user:',
  CONVERSATION: 'conversation:',
} as const;

// ==================== REDIS KEY PATTERNS ====================

export const MESSAGING_REDIS_KEYS = {
  ONLINE: 'online',
  SOCKET: 'socket',
  TYPING: 'typing',
  USER_CONVERSATIONS: 'user:conversations',
} as const;
