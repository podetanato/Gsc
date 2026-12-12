import type { ChatMessage, ReadReceiptEntry, RoomSummary } from '../types/chat';

export const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function validateHandle(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  if (!HANDLE_PATTERN.test(clean)) {
    return 'ユーザーIDは3〜20文字の半角英小文字・数字・アンダースコアで入力してください。';
  }
  return null;
}

export function validateDisplayName(raw: string): string | null {
  const clean = raw.trim();
  if (clean.length < 1 || clean.length > 30) {
    return '表示名は1〜30文字で入力してください。';
  }
  return null;
}

export function validatePassword(raw: string): string | null {
  if (raw.length < 6) {
    return 'パスワードは6文字以上で入力してください。';
  }
  return null;
}

export function formatTimeJa(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageMime(mime: string): boolean {
  return mime.toLowerCase().startsWith('image/');
}

export function getOtherReaders(message: ChatMessage): ReadReceiptEntry[] {
  return message.readBy.filter((entry) => entry.userId !== message.senderId);
}

export function formatReadReceiptLabel(
  message: ChatMessage,
  currentUserId: string,
  roomType: 'dm' | 'group'
): string | null {
  if (message.senderId !== currentUserId) return null;
  const readers = getOtherReaders(message);
  if (readers.length === 0) return null;
  if (roomType === 'dm') return '既読';
  return `既読 ${readers.length}`;
}

export function filterAndSortRooms(rooms: RoomSummary[], query: string): RoomSummary[] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? rooms.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.lastMessageText.toLowerCase().includes(q)
      )
    : rooms;
  return [...filtered].sort((a, b) => (a.lastMessageAt < b.lastMessageAt ? 1 : -1));
}

export function countTotalUnread(rooms: RoomSummary[]): number {
  return rooms.reduce((sum, r) => sum + Math.max(0, r.unreadCount || 0), 0);
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeAttachmentUrl(url: string): boolean {
  if (url.startsWith('/api/uploads/')) return true;
  return isSafeHttpUrl(url);
}

