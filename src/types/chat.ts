export interface PublicUser {
  userId: string;
  handle: string;
  displayName: string;
  createdAt: string;
}

export type RelationStatus = 'none' | 'pending_sent' | 'pending_received' | 'accepted';

export interface UserSearchResult {
  userId: string;
  handle: string;
  displayName: string;
  relationStatus: RelationStatus;
  requestId: string | null;
}

export interface FriendRequestItem {
  requestId: string;
  user: PublicUser;
  createdAt: string;
}

export interface FriendsData {
  friends: PublicUser[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
}

export interface RoomMemberInfo {
  userId: string;
  handle: string;
  displayName: string;
  role: 'owner' | 'member';
}

export interface RoomSummary {
  roomId: string;
  type: 'dm' | 'group';
  name: string;
  members: RoomMemberInfo[];
  unreadCount: number;
  lastMessageText: string;
  lastMessageAt: string;
}

export interface AttachmentInfo {
  url: string;
  name: string;
  mime: string;
  size: number;
}

export interface ReadReceiptEntry {
  userId: string;
  displayName: string;
  readAt: string;
}

export interface ChatMessage {
  messageId: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  text: string;
  attachment: AttachmentInfo | null;
  readBy: ReadReceiptEntry[];
  createdAt: string;
}

export interface WorkspacePayload {
  me: PublicUser;
  rooms: RoomSummary[];
  messages: ChatMessage[];
  friendsData: FriendsData;
}

export interface KanseihinFiles {
  codeGs: string;
  indexHtml: string;
  readmeMd: string;
}
