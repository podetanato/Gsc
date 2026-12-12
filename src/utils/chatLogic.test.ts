import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countTotalUnread,
  filterAndSortRooms,
  formatFileSize,
  formatReadReceiptLabel,
  getOtherReaders,
  isImageMime,
  isSafeAttachmentUrl,
  isSafeHttpUrl,
  validateDisplayName,
  validateHandle,
  validatePassword,
} from './chatLogic';
import type { ChatMessage, RoomSummary } from '../types/chat';

test('handle and account validation rules enforce bounds cleanly', () => {
  assert.equal(validateHandle('sakura_01'), null);
  assert.notEqual(validateHandle('ab'), null);
  assert.notEqual(validateHandle('bad handle!'), null);
  assert.equal(validateDisplayName('佐藤 さくら'), null);
  assert.notEqual(validateDisplayName('   '), null);
  assert.equal(validatePassword('secret12'), null);
  assert.notEqual(validatePassword('12345'), null);
});

test('read receipt formatting differentiates DM and group messages', () => {
  const dmMsg: ChatMessage = {
    messageId: 'm1',
    roomId: 'r1',
    senderId: 'u1',
    senderName: 'さくら',
    senderHandle: 'sakura',
    text: 'こんにちは',
    attachment: null,
    readBy: [
      { userId: 'u1', displayName: 'さくら', readAt: '2026-12-11T10:00:00.000Z' },
      { userId: 'u2', displayName: '健司', readAt: '2026-12-11T10:01:00.000Z' },
    ],
    createdAt: '2026-12-11T10:00:00.000Z',
  };

  assert.equal(getOtherReaders(dmMsg).length, 1);
  assert.equal(formatReadReceiptLabel(dmMsg, 'u1', 'dm'), '既読');
  assert.equal(formatReadReceiptLabel(dmMsg, 'u1', 'group'), '既読 1');
  assert.equal(formatReadReceiptLabel(dmMsg, 'u2', 'dm'), null);

  const unreadMsg: ChatMessage = {
    ...dmMsg,
    readBy: [{ userId: 'u1', displayName: 'さくら', readAt: '2026-12-11T10:00:00.000Z' }],
  };
  assert.equal(formatReadReceiptLabel(unreadMsg, 'u1', 'dm'), null);
});

test('room filtering, sorting, and unread aggregation work deterministically', () => {
  const rooms: RoomSummary[] = [
    {
      roomId: 'r1',
      type: 'dm',
      name: '高橋 健司',
      members: [],
      unreadCount: 2,
      lastMessageText: '資料送りました',
      lastMessageAt: '2026-12-11T09:00:00.000Z',
    },
    {
      roomId: 'r2',
      type: 'group',
      name: 'デザイン定例',
      members: [],
      unreadCount: 1,
      lastMessageText: '明日10時からです',
      lastMessageAt: '2026-12-11T11:00:00.000Z',
    },
  ];

  const sorted = filterAndSortRooms(rooms, '');
  assert.equal(sorted[0].roomId, 'r2');
  assert.equal(sorted[1].roomId, 'r1');
  assert.equal(filterAndSortRooms(rooms, 'デザイン').length, 1);
  assert.equal(countTotalUnread(rooms), 3);
});

test('file formatting, image mime detection, and URL safety guard work', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(3 * 1024 * 1024), '3.0 MB');
  assert.equal(isImageMime('image/png'), true);
  assert.equal(isImageMime('application/pdf'), false);
  assert.equal(isSafeHttpUrl('https://files.catbox.moe/abc123.png'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAttachmentUrl('/api/uploads/abc123.png'), true);
  assert.equal(isSafeAttachmentUrl('javascript:alert(1)'), false);
});
