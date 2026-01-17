// backend/src/shared/events/types.ts

/**
 * Event Types
 * Type definitions for all application events
 */

// ==================== USER EVENTS ====================

export interface UserCreatedEvent {
  userId: string;
  email: string;
  username: string;
}

export interface UserUpdatedEvent {
  userId: string;
  fields: string[];
}

export interface UserDeletedEvent {
  userId: string;
}

export interface UserSettingsUpdatedEvent {
  userId: string;
}

export interface UserFollowedEvent {
  followerId: string;
  followingId: string;
  status: 'active' | 'pending';
  followerUsername?: string;
  followerDisplayName?: string;
  followerAvatar?: string;
}

export interface UserUnfollowedEvent {
  followerId: string;
  followingId: string;
}

export interface UserFollowAcceptedEvent {
  followerId: string;
  followingId: string;
}

export interface UserFollowRejectedEvent {
  followerId: string;
  followingId: string;
}

export interface UserBlockedEvent {
  blockerId: string;
  blockedId: string;
}

export interface UserUnblockedEvent {
  blockerId: string;
  unblockedId: string;
}

// ==================== POST EVENTS ====================

export interface PostCreatedEvent {
  post: {
    id: string;
    authorId: string;
    type: string;
    hashtags: string[];
    mentions: string[];
  };
  authorId: string;
}

export interface PostUpdatedEvent {
  postId: string;
  authorId: string;
  fields: string[];
}

export interface PostDeletedEvent {
  postId: string;
  authorId: string;
}

export interface PostLikedEvent {
  postId: string;
  userId: string;
  authorId: string;
  postAuthorId?: string;
  likerId?: string;
  likerUsername?: string;
  likerDisplayName?: string;
  likerAvatar?: string;
}

export interface PostUnlikedEvent {
  postId: string;
  userId: string;
}

export interface PostRepostedEvent {
  postId: string;
  repostId: string;
  userId: string;
  authorId: string;
}

export interface PostQuotedEvent {
  postId: string;
  quoteId: string;
  userId: string;
  authorId: string;
}

// ==================== COMMENT EVENTS ====================

export interface CommentCreatedEvent {
  comment: {
    id: string;
    postId: string;
    authorId: string;
    parentId?: string;
  };
  postId: string;
  userId: string;
  authorId: string;
  parentId?: string;
}

export interface CommentDeletedEvent {
  commentId: string;
  postId: string;
  userId: string;
}

export interface CommentLikedEvent {
  commentId: string;
  userId: string;
  authorId: string;
  postId: string;
}

// ==================== MESSAGE EVENTS ====================

export interface MessageSentEvent {
  message?: {
    id: string;
    conversationId: string;
    senderId: string;
    type: string;
  };
  conversationId?: string;
  recipientIds?: string[];
  senderId?: string;
  senderUsername?: string;
  senderDisplayName?: string;
  senderAvatar?: string;
}

export interface MessageDeliveredEvent {
  messageId: string;
  conversationId: string;
  userId: string;
  deliveredTo?: string;
}

export interface MessageReadEvent {
  messageId: string;
  conversationId: string;
  userId: string;
  readBy?: string;
}

export interface ConversationCreatedEvent {
  conversationId?: string;
  conversation?: string;
  participantIds?: string[];
  participants?: string[];
  createdBy?: string;
  type?: string;
  metadata?: Record<string, unknown>;
}

// ==================== MEDIA EVENTS ====================

export interface MediaProcessedEvent {
  mediaId: string;
  status: 'ready' | 'failed';
  userId: string;
  error?: string;
}

export interface MediaUploadedEvent {
  mediaId: string;
  userId: string;
  type: 'image' | 'video' | 'voice';
}

// ==================== NOTIFICATION EVENTS ====================

export interface NotificationCreatedEvent {
  notificationId?: string;
  notification?: string;
  userId: string;
  type: string;
  data?: Record<string, unknown>;
  actorId?: string;
}

export interface PushNotificationSentEvent {
  userId: string;
  success: boolean;
  error?: string;
}

// ==================== AUTH EVENTS ====================

export interface UserLoggedInEvent {
  userId: string;
  deviceId?: string;
  ip?: string;
  userAgent?: string;
  platform?: 'ios' | 'android' | 'web';
}

export interface UserLoggedOutEvent {
  userId: string;
  deviceId: string;
}

export interface PasswordChangedEvent {
  userId: string;
}

export interface PasswordResetRequestedEvent {
  userId: string;
  email: string;
  username?: string;
  resetToken?: string;
}

// ==================== MAIN EVENT MAP ====================

export interface AppEvents {
  // User events
  'user.created': UserCreatedEvent;
  'user.updated': UserUpdatedEvent;
  'user.deleted': UserDeletedEvent;
  'user.settingsUpdated': UserSettingsUpdatedEvent;
  'user.followed': UserFollowedEvent;
  'user.unfollowed': UserUnfollowedEvent;
  'user.followAccepted': UserFollowAcceptedEvent;
  'user.followRejected': UserFollowRejectedEvent;
  'user.blocked': UserBlockedEvent;
  'user.unblocked': UserUnblockedEvent;
  'user.mentioned': {
    mentionedUserId: string;
    mentionerId: string;
    mentionerUsername: string;
    mentionerDisplayName: string;
    mentionerAvatar?: string;
    postId: string;
    postPreview: string;
  };

  // Post events
  'post.created': PostCreatedEvent;
  'post.updated': PostUpdatedEvent;
  'post.deleted': PostDeletedEvent;
  'post.liked': PostLikedEvent;
  'post.unliked': PostUnlikedEvent;
  'post.reposted': PostRepostedEvent;
  'post.quoted': PostQuotedEvent;
  'post.commented': {
    postId: string;
    postAuthorId: string;
    commenterId: string;
    commenterUsername: string;
    commenterDisplayName: string;
    commenterAvatar?: string;
    commentPreview: string;
    isReply?: boolean;
    parentCommentAuthorId?: string;
  };

  // Comment events
  'comment.created': CommentCreatedEvent;
  'comment.deleted': CommentDeletedEvent;
  'comment.liked': CommentLikedEvent;

  // Message events
  'message.sent': MessageSentEvent;
  'message.delivered': MessageDeliveredEvent;
  'message.read': MessageReadEvent;
  'message.deleted': { messageId: string; conversationId: string; deletedBy: string };
  'conversation.created': ConversationCreatedEvent;
  'conversation.deleted': { conversationId: string; deletedBy: string };

  // Media events
  'media.processed': MediaProcessedEvent;
  'media.uploaded': MediaUploadedEvent;
  'media.videoQueued': { mediaId: string; userId: string };
  'media.deleted': { mediaId: string; userId: string };

  // Notification events
  'notification.created': NotificationCreatedEvent;
  'push.sent': PushNotificationSentEvent;
  'push.send': { userId: string; title: string; body: string; data?: Record<string, unknown> };
  'device.registered': { userId: string; deviceToken: string; platform: string };
  'device.unregistered': { userId: string; deviceToken: string };

  // Auth events
  'auth.login': UserLoggedInEvent;
  'auth.logout': UserLoggedOutEvent;
  'auth.passwordChanged': PasswordChangedEvent;
  'auth.passwordResetRequested': PasswordResetRequestedEvent;

  // Additional user events
  'user.registered': UserCreatedEvent;
  'user.loggedIn': UserLoggedInEvent;
  'user.passwordChanged': PasswordChangedEvent;
  'user.emailVerified': { userId: string; email: string };

  // Email events
  'email.passwordReset': PasswordResetRequestedEvent;
  'email.verification': { userId: string; email: string; token: string };

  // Admin events
  'admin.userBanned': { userId: string; adminId: string; reason?: string; permanent?: boolean };
  'admin.userUnbanned': { userId: string; adminId: string };
  'admin.userSuspended': { userId: string; adminId: string; reason?: string; duration?: number; suspendedUntil?: Date };
  'admin.userUnsuspended': { userId: string; adminId: string };
  'admin.userVerificationChanged': { userId: string; adminId: string; verified: boolean };
  'admin.postDeleted': { postId: string; adminId: string; reason?: string };
  'admin.commentDeleted': { commentId: string; adminId: string; reason?: string };

  // Report events
  'report.created': { reportId: string; targetType: string; targetId: string; reporterId: string; reason?: string };
  'report.resolved': { reportId: string; adminId: string; action: string; resolvedBy?: string };
  'report.dismissed': { reportId: string; adminId: string; reason?: string; dismissedBy?: string };

  // Notification events (create)
  'notification.create': NotificationCreatedEvent;

  // Dating events
  'dating.matched': { matchId: string; userId1: string; userId2: string; users?: string[] };
  'dating.liked': { swiperId: string; targetId: string; action: string };
  'dating.unmatched': { matchId: string; userId: string; reason?: string };
  'dating.profileCreated': { profileId: string; userId: string };
  'dating.profileUpdated': { profileId: string; userId: string; fields: string[] };
  'dating.profileDeleted': { profileId: string; userId: string };
  'dating.boostActivated': { profileId: string; userId: string; duration: number };

  // Messaging events
  'messaging.createConversation': ConversationCreatedEvent;
}

export type EventName = keyof AppEvents;
