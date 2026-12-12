import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const PORT = Number(process.env.PORT) || 3000;
const STORE_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(STORE_DIR, 'chat-store.json');
const UPLOADS_DIR = path.join(STORE_DIR, 'uploads');
const KANSEIHIN_DIR = path.resolve(process.cwd(), 'kanseihin');
const CATBOX_API_URL = 'https://catbox.moe/user/api.php';
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

interface StoredUser {
  userId: string;
  handle: string;
  displayName: string;
  passwordHash: string | null;
  salt: string | null;
  isDemo: boolean;
  createdAt: string;
}

interface StoredFriend {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted';
  createdAt: string;
  updatedAt: string;
}

interface StoredRoom {
  roomId: string;
  type: 'dm' | 'group';
  name: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredRoomMember {
  id: string;
  roomId: string;
  userId: string;
  role: 'owner' | 'member';
  lastReadAt: string;
  joinedAt: string;
}

interface StoredReadReceipt {
  userId: string;
  readAt: string;
}

interface StoredAttachment {
  url: string;
  name: string;
  mime: string;
  size: number;
}

interface StoredMessage {
  messageId: string;
  roomId: string;
  senderId: string;
  text: string;
  attachment: StoredAttachment | null;
  readBy: StoredReadReceipt[];
  createdAt: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

interface ChatStore {
  users: StoredUser[];
  friends: StoredFriend[];
  rooms: StoredRoom[];
  roomMembers: StoredRoomMember[];
  messages: StoredMessage[];
  sessions: StoredSession[];
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  tokenHash?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function toPublicUser(u: StoredUser) {
  return {
    userId: u.userId,
    handle: u.handle,
    displayName: u.displayName,
    createdAt: u.createdAt,
  };
}

function createInitialStore(): ChatStore {
  const t0 = '2026-12-11T08:00:00.000Z';
  const t1 = '2026-12-11T09:15:00.000Z';
  const t2 = '2026-12-11T09:18:00.000Z';
  const t3 = '2026-12-11T10:30:00.000Z';
  const t4 = '2026-12-11T10:42:00.000Z';

  const users: StoredUser[] = [
    {
      userId: 'usr_sakura',
      handle: 'sakura',
      displayName: '佐藤 さくら',
      passwordHash: null,
      salt: null,
      isDemo: true,
      createdAt: t0,
    },
    {
      userId: 'usr_kenji',
      handle: 'kenji',
      displayName: '高橋 健司',
      passwordHash: null,
      salt: null,
      isDemo: true,
      createdAt: t0,
    },
    {
      userId: 'usr_aoi',
      handle: 'aoi',
      displayName: '鈴木 葵',
      passwordHash: null,
      salt: null,
      isDemo: true,
      createdAt: t0,
    },
    {
      userId: 'usr_ren',
      handle: 'ren',
      displayName: '中村 蓮',
      passwordHash: null,
      salt: null,
      isDemo: true,
      createdAt: t0,
    },
    {
      userId: 'usr_yui',
      handle: 'yui',
      displayName: '田中 結衣',
      passwordHash: null,
      salt: null,
      isDemo: true,
      createdAt: t0,
    },
  ];

  const friends: StoredFriend[] = [
    {
      id: 'fr_1',
      fromUserId: 'usr_sakura',
      toUserId: 'usr_kenji',
      status: 'accepted',
      createdAt: t0,
      updatedAt: t0,
    },
    {
      id: 'fr_2',
      fromUserId: 'usr_sakura',
      toUserId: 'usr_aoi',
      status: 'accepted',
      createdAt: t0,
      updatedAt: t0,
    },
    {
      id: 'fr_3',
      fromUserId: 'usr_kenji',
      toUserId: 'usr_aoi',
      status: 'accepted',
      createdAt: t0,
      updatedAt: t0,
    },
    {
      id: 'fr_4',
      fromUserId: 'usr_ren',
      toUserId: 'usr_sakura',
      status: 'pending',
      createdAt: t1,
      updatedAt: t1,
    },
  ];

  const rooms: StoredRoom[] = [
    {
      roomId: 'dm_sakura_kenji',
      type: 'dm',
      name: '',
      createdBy: 'usr_sakura',
      createdAt: t0,
      updatedAt: t2,
    },
    {
      roomId: 'grp_design',
      type: 'group',
      name: 'デザイン定例',
      createdBy: 'usr_sakura',
      createdAt: t0,
      updatedAt: t4,
    },
  ];

  const roomMembers: StoredRoomMember[] = [
    { id: 'rm_1', roomId: 'dm_sakura_kenji', userId: 'usr_sakura', role: 'member', lastReadAt: t2, joinedAt: t0 },
    { id: 'rm_2', roomId: 'dm_sakura_kenji', userId: 'usr_kenji', role: 'member', lastReadAt: t2, joinedAt: t0 },
    { id: 'rm_3', roomId: 'grp_design', userId: 'usr_sakura', role: 'owner', lastReadAt: t3, joinedAt: t0 },
    { id: 'rm_4', roomId: 'grp_design', userId: 'usr_kenji', role: 'member', lastReadAt: t4, joinedAt: t0 },
    { id: 'rm_5', roomId: 'grp_design', userId: 'usr_aoi', role: 'member', lastReadAt: t4, joinedAt: t0 },
  ];

  const messages: StoredMessage[] = [
    {
      messageId: 'msg_1',
      roomId: 'dm_sakura_kenji',
      senderId: 'usr_kenji',
      text: 'スプレッドシート連携のチャット仕様、確認しました。シンプルで見やすいですね。',
      attachment: null,
      readBy: [
        { userId: 'usr_kenji', readAt: t1 },
        { userId: 'usr_sakura', readAt: t1 },
      ],
      createdAt: t1,
    },
    {
      messageId: 'msg_2',
      roomId: 'dm_sakura_kenji',
      senderId: 'usr_sakura',
      text: 'ありがとうございます！ファイル添付はCatbox経由でテストできるようにしてあります。',
      attachment: null,
      readBy: [
        { userId: 'usr_sakura', readAt: t2 },
        { userId: 'usr_kenji', readAt: t2 },
      ],
      createdAt: t2,
    },
    {
      messageId: 'msg_3',
      roomId: 'grp_design',
      senderId: 'usr_sakura',
      text: '本日の定例は15:00から始めましょう。画面構成のフィードバックがあればこちらにお願いします。',
      attachment: null,
      readBy: [
        { userId: 'usr_sakura', readAt: t3 },
        { userId: 'usr_kenji', readAt: t3 },
        { userId: 'usr_aoi', readAt: t3 },
      ],
      createdAt: t3,
    },
    {
      messageId: 'msg_4',
      roomId: 'grp_design',
      senderId: 'usr_aoi',
      text: '白とゴシック体のバランスが良くて読みやすいです。15:00に参加します！',
      attachment: null,
      readBy: [
        { userId: 'usr_aoi', readAt: t4 },
        { userId: 'usr_kenji', readAt: t4 },
      ],
      createdAt: t4,
    },
  ];

  return { users, friends, rooms, roomMembers, messages, sessions: [] };
}

function loadStore(): ChatStore {
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const seeded = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as ChatStore;
    if (!Array.isArray(parsed.users)) throw new Error('Invalid store');
    return parsed;
  } catch {
    const seeded = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
}

let store: ChatStore = loadStore();

function saveStore(): void {
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function issueSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => s.expiresAt > now);
  store.sessions.push({
    tokenHash: hashToken(token),
    userId,
    expiresAt: now + SESSION_TTL_MS,
  });
  saveStore();
  return token;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: '認証が必要です。ログインしてください。' });
    return;
  }
  const token = header.slice(7).trim();
  const tHash = hashToken(token);
  const now = Date.now();
  const session = store.sessions.find((s) => s.tokenHash === tHash && s.expiresAt > now);
  if (!session) {
    res.status(401).json({ error: 'セッションの有効期限が切れました。再ログインしてください。' });
    return;
  }
  const user = store.users.find((u) => u.userId === session.userId);
  if (!user) {
    res.status(401).json({ error: 'ユーザーが見つかりません。' });
    return;
  }
  session.expiresAt = now + SESSION_TTL_MS;
  req.currentUser = user;
  req.tokenHash = tHash;
  next();
}

function buildFriendsData(meId: string) {
  const usersMap = new Map(store.users.map((u) => [u.userId, toPublicUser(u)]));
  const friends: ReturnType<typeof toPublicUser>[] = [];
  const incomingRequests: { requestId: string; user: ReturnType<typeof toPublicUser>; createdAt: string }[] = [];
  const outgoingRequests: { requestId: string; user: ReturnType<typeof toPublicUser>; createdAt: string }[] = [];

  for (const rel of store.friends) {
    if (rel.status === 'accepted') {
      const friendId = rel.fromUserId === meId ? rel.toUserId : rel.toUserId === meId ? rel.fromUserId : null;
      const u = friendId ? usersMap.get(friendId) : undefined;
      if (u) friends.push(u);
    } else if (rel.status === 'pending') {
      if (rel.toUserId === meId) {
        const u = usersMap.get(rel.fromUserId);
        if (u) incomingRequests.push({ requestId: rel.id, user: u, createdAt: rel.createdAt });
      } else if (rel.fromUserId === meId) {
        const u = usersMap.get(rel.toUserId);
        if (u) outgoingRequests.push({ requestId: rel.id, user: u, createdAt: rel.createdAt });
      }
    }
  }

  return { friends, incomingRequests, outgoingRequests };
}

function markRoomAsReadInternal(meId: string, roomId: string): boolean {
  const now = nowIso();
  let changed = false;
  for (const msg of store.messages) {
    if (msg.roomId !== roomId || msg.senderId === meId) continue;
    if (!msg.readBy.some((r) => r.userId === meId)) {
      msg.readBy.push({ userId: meId, readAt: now });
      changed = true;
    }
  }
  const membership = store.roomMembers.find((m) => m.roomId === roomId && m.userId === meId);
  if (membership && changed) {
    membership.lastReadAt = now;
  }
  if (changed) saveStore();
  return changed;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  /* ---------------- Auth API ---------------- */
  app.post('/api/auth/register', (req, res) => {
    const cleanHandle = String(req.body?.handle || '').trim().toLowerCase();
    const cleanName = String(req.body?.displayName || '').trim();
    const rawPassword = String(req.body?.password || '');

    if (!/^[a-z0-9_]{3,20}$/.test(cleanHandle)) {
      res.status(400).json({ error: 'ユーザーIDは3〜20文字の半角英小文字・数字・アンダースコアで入力してください。' });
      return;
    }
    if (cleanName.length < 1 || cleanName.length > 30) {
      res.status(400).json({ error: '表示名は1〜30文字で入力してください。' });
      return;
    }
    if (rawPassword.length < 6) {
      res.status(400).json({ error: 'パスワードは6文字以上で入力してください。' });
      return;
    }
    if (store.users.some((u) => u.handle === cleanHandle)) {
      res.status(409).json({ error: 'このユーザーIDは既に使用されています。' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const user: StoredUser = {
      userId: makeId('usr'),
      handle: cleanHandle,
      displayName: cleanName,
      passwordHash: hashPassword(rawPassword, salt),
      salt,
      isDemo: false,
      createdAt: nowIso(),
    };
    store.users.push(user);
    const token = issueSession(user.userId);
    res.status(201).json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const cleanHandle = String(req.body?.handle || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '');

    const user = store.users.find((u) => u.handle === cleanHandle);
    if (!user || !user.passwordHash || !user.salt) {
      res.status(401).json({ error: 'ユーザーIDまたはパスワードが正しくありません。' });
      return;
    }
    if (!verifyPassword(rawPassword, user.salt, user.passwordHash)) {
      res.status(401).json({ error: 'ユーザーIDまたはパスワードが正しくありません。' });
      return;
    }
    const token = issueSession(user.userId);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/demo', (req, res) => {
    const handle = String(req.body?.handle || '').trim().toLowerCase();
    const user = store.users.find((u) => u.handle === handle && u.isDemo === true);
    if (!user) {
      res.status(404).json({ error: '指定されたデモアカウントが見つかりません。' });
      return;
    }
    const token = issueSession(user.userId);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    store.sessions = store.sessions.filter((s) => s.tokenHash !== req.tokenHash);
    saveStore();
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: toPublicUser(req.currentUser!) });
  });

  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
    const cleanName = String(req.body?.displayName || '').trim();
    if (cleanName.length < 1 || cleanName.length > 30) {
      res.status(400).json({ error: '表示名は1〜30文字で入力してください。' });
      return;
    }
    req.currentUser!.displayName = cleanName;
    saveStore();
    res.json({ user: toPublicUser(req.currentUser!) });
  });

  /* ---------------- Friends API ---------------- */
  app.get('/api/users/search', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const q = String(req.query.q || '').trim().toLowerCase();

    const results = store.users
      .filter((u) => {
        if (u.userId === me.userId) return false;
        if (!q) return true;
        return u.handle.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
      })
      .slice(0, 30)
      .map((u) => {
        const rel = store.friends.find(
          (r) =>
            (r.fromUserId === me.userId && r.toUserId === u.userId) ||
            (r.fromUserId === u.userId && r.toUserId === me.userId)
        );
        let relationStatus: 'none' | 'pending_sent' | 'pending_received' | 'accepted' = 'none';
        let requestId: string | null = null;
        if (rel) {
          requestId = rel.id;
          if (rel.status === 'accepted') relationStatus = 'accepted';
          else if (rel.fromUserId === me.userId) relationStatus = 'pending_sent';
          else relationStatus = 'pending_received';
        }
        return {
          userId: u.userId,
          handle: u.handle,
          displayName: u.displayName,
          relationStatus,
          requestId,
        };
      });

    res.json({ users: results });
  });

  app.post('/api/friends/request', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const targetUserId = String(req.body?.targetUserId || '').trim();
    if (!targetUserId || targetUserId === me.userId) {
      res.status(400).json({ error: '不正な対象ユーザーです。' });
      return;
    }
    if (!store.users.some((u) => u.userId === targetUserId)) {
      res.status(404).json({ error: '対象ユーザーが存在しません。' });
      return;
    }

    const existing = store.friends.find(
      (r) =>
        (r.fromUserId === me.userId && r.toUserId === targetUserId) ||
        (r.fromUserId === targetUserId && r.toUserId === me.userId)
    );
    if (existing) {
      if (existing.status === 'accepted') {
        res.status(409).json({ error: '既に友達です。' });
        return;
      }
      if (existing.fromUserId === me.userId) {
        res.status(409).json({ error: '既に友達申請を送信済みです。' });
        return;
      }
      existing.status = 'accepted';
      existing.updatedAt = nowIso();
      saveStore();
      res.json({ status: 'accepted', id: existing.id });
      return;
    }

    const now = nowIso();
    const record: StoredFriend = {
      id: makeId('fr'),
      fromUserId: me.userId,
      toUserId: targetUserId,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    store.friends.push(record);
    saveStore();
    res.status(201).json({ status: 'pending', id: record.id });
  });

  app.post('/api/friends/respond', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const requestId = String(req.body?.requestId || '').trim();
    const accept = Boolean(req.body?.accept);

    const idx = store.friends.findIndex((r) => r.id === requestId);
    if (idx === -1) {
      res.status(404).json({ error: '友達申請が見つかりません。' });
      return;
    }
    const rel = store.friends[idx];
    if (rel.toUserId !== me.userId && rel.fromUserId !== me.userId) {
      res.status(403).json({ error: '権限がありません。' });
      return;
    }

    if (accept) {
      if (rel.toUserId !== me.userId) {
        res.status(403).json({ error: '受信した申請のみ承認できます。' });
        return;
      }
      rel.status = 'accepted';
      rel.updatedAt = nowIso();
      saveStore();
      res.json({ ok: true, status: 'accepted' });
      return;
    }

    store.friends.splice(idx, 1);
    saveStore();
    res.json({ ok: true, status: 'removed' });
  });

  /* ---------------- Rooms (DM & Group) API ---------------- */
  app.post('/api/rooms/dm', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const friendUserId = String(req.body?.friendUserId || '').trim();
    if (!friendUserId || friendUserId === me.userId) {
      res.status(400).json({ error: '不正な相手ユーザーです。' });
      return;
    }

    const isFriend = store.friends.some(
      (r) =>
        r.status === 'accepted' &&
        ((r.fromUserId === me.userId && r.toUserId === friendUserId) ||
          (r.fromUserId === friendUserId && r.toUserId === me.userId))
    );
    if (!isFriend) {
      res.status(403).json({ error: '友達になってからDMを開始できます。' });
      return;
    }

    for (const rm of store.rooms) {
      if (rm.type !== 'dm') continue;
      const memberIds = store.roomMembers.filter((m) => m.roomId === rm.roomId).map((m) => m.userId);
      if (memberIds.length === 2 && memberIds.includes(me.userId) && memberIds.includes(friendUserId)) {
        res.json({ roomId: rm.roomId });
        return;
      }
    }

    const now = nowIso();
    const roomId = makeId('dm');
    store.rooms.push({
      roomId,
      type: 'dm',
      name: '',
      createdBy: me.userId,
      createdAt: now,
      updatedAt: now,
    });
    store.roomMembers.push(
      { id: makeId('rm'), roomId, userId: me.userId, role: 'member', lastReadAt: now, joinedAt: now },
      { id: makeId('rm'), roomId, userId: friendUserId, role: 'member', lastReadAt: now, joinedAt: now }
    );
    saveStore();
    res.status(201).json({ roomId });
  });

  app.post('/api/rooms/group', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const cleanName = String(req.body?.name || '').trim();
    const rawMemberIds = Array.isArray(req.body?.memberUserIds) ? req.body.memberUserIds : [];

    if (cleanName.length < 1 || cleanName.length > 40) {
      res.status(400).json({ error: 'グループ名は1〜40文字で入力してください。' });
      return;
    }

    const uniqueIds = Array.from(
      new Set<string>([me.userId, ...rawMemberIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)])
    );
    if (uniqueIds.length < 2) {
      res.status(400).json({ error: 'グループに追加するメンバーを1名以上選択してください。' });
      return;
    }
    const validUserIds = new Set(store.users.map((u) => u.userId));
    if (uniqueIds.some((id) => !validUserIds.has(id))) {
      res.status(400).json({ error: '無効なメンバーが含まれています。' });
      return;
    }

    const now = nowIso();
    const roomId = makeId('grp');
    store.rooms.push({
      roomId,
      type: 'group',
      name: cleanName,
      createdBy: me.userId,
      createdAt: now,
      updatedAt: now,
    });
    for (const uid of uniqueIds) {
      store.roomMembers.push({
        id: makeId('rm'),
        roomId,
        userId: uid,
        role: uid === me.userId ? 'owner' : 'member',
        lastReadAt: now,
        joinedAt: now,
      });
    }
    saveStore();
    res.status(201).json({ roomId });
  });

  app.post('/api/rooms/:roomId/members', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const roomId = String(req.params.roomId || '');
    const room = store.rooms.find((r) => r.roomId === roomId && r.type === 'group');
    if (!room) {
      res.status(404).json({ error: 'グループが見つかりません。' });
      return;
    }
    const members = store.roomMembers.filter((m) => m.roomId === roomId);
    if (!members.some((m) => m.userId === me.userId)) {
      res.status(403).json({ error: 'このグループのメンバーではありません。' });
      return;
    }

    const toAdd: string[] = Array.isArray(req.body?.userIds)
      ? req.body.userIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)
      : [];
    const existingSet = new Set(members.map((m) => m.userId));
    const validUserIds = new Set(store.users.map((u) => u.userId));
    const now = nowIso();

    for (const uid of toAdd) {
      if (validUserIds.has(uid) && !existingSet.has(uid)) {
        store.roomMembers.push({
          id: makeId('rm'),
          roomId,
          userId: uid,
          role: 'member',
          lastReadAt: now,
          joinedAt: now,
        });
        existingSet.add(uid);
      }
    }
    saveStore();
    res.json({ ok: true });
  });

  app.post('/api/rooms/:roomId/leave', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const roomId = String(req.params.roomId || '');
    const idx = store.roomMembers.findIndex((m) => m.roomId === roomId && m.userId === me.userId);
    if (idx === -1) {
      res.status(404).json({ error: '参加しているグループではありません。' });
      return;
    }
    store.roomMembers.splice(idx, 1);
    saveStore();
    res.json({ ok: true });
  });

  app.post('/api/rooms/:roomId/read', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const roomId = String(req.params.roomId || '');
    const isMember = store.roomMembers.some((m) => m.roomId === roomId && m.userId === me.userId);
    if (!isMember) {
      res.status(403).json({ error: '権限がありません。' });
      return;
    }
    markRoomAsReadInternal(me.userId, roomId);
    res.json({ ok: true });
  });

  /* ---------------- Catbox Upload API ---------------- */
  app.post('/api/upload', requireAuth, async (req: AuthedRequest, res) => {
    const fileNameRaw = String(req.body?.fileName || 'file');
    const mimeType = String(req.body?.mimeType || 'application/octet-stream');
    const dataBase64 = String(req.body?.dataBase64 || '');

    if (!dataBase64) {
      res.status(400).json({ error: 'ファイルデータが空です。' });
      return;
    }

    const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0) {
      res.status(400).json({ error: '有効なファイルデータではありません。' });
      return;
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'ファイルサイズは25MB以下にしてください。' });
      return;
    }

    const safeName = path.basename(fileNameRaw).replace(/[^\w.\-\u3040-\u30FF\u4E00-\u9FFF]/g, '_');

    const saveLocalFallback = () => {
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }
      const ext = path.extname(safeName).replace(/[^.\w]/g, '').slice(0, 12);
      const storedId = `${crypto.randomBytes(8).toString('hex')}${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, storedId);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        throw new Error('Invalid upload path');
      }
      fs.writeFileSync(targetPath, buffer);
      return `/api/uploads/${storedId}`;
    };

    try {
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      if (process.env.CATBOX_USERHASH) {
        form.append('userhash', process.env.CATBOX_USERHASH.trim());
      }
      form.append('fileToUpload', new Blob([buffer], { type: mimeType }), safeName);

      const catboxRes = await fetch(CATBOX_API_URL, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15000),
      });
      const text = (await catboxRes.text()).trim();

      if (catboxRes.ok && text.startsWith('https://')) {
        res.json({
          url: text,
          name: safeName,
          mime: mimeType,
          size: buffer.length,
        });
        return;
      }

      // CatboxがクラウドIPを412等でブロックしているプレビュー環境用フォールバック
      const fallbackUrl = saveLocalFallback();
      res.json({
        url: fallbackUrl,
        name: safeName,
        mime: mimeType,
        size: buffer.length,
      });
    } catch {
      const fallbackUrl = saveLocalFallback();
      res.json({
        url: fallbackUrl,
        name: safeName,
        mime: mimeType,
        size: buffer.length,
      });
    }
  });

  app.get('/api/uploads/:fileId', (req, res) => {
    const rawId = String(req.params.fileId || '');
    const cleanId = path.basename(rawId).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleanId) {
      res.status(400).end();
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, cleanId);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(targetPath);
  });

  /* ---------------- Messages & Workspace Sync API ---------------- */
  app.post('/api/messages', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const roomId = String(req.body?.roomId || '').trim();
    const cleanText = String(req.body?.text || '').trim();
    const rawAtt = req.body?.attachment;

    const hasAttachment =
      rawAtt &&
      typeof rawAtt.url === 'string' &&
      (rawAtt.url.startsWith('https://') ||
        rawAtt.url.startsWith('http://') ||
        rawAtt.url.startsWith('/api/uploads/'));

    if (!cleanText && !hasAttachment) {
      res.status(400).json({ error: 'メッセージまたはファイルを入力してください。' });
      return;
    }
    if (cleanText.length > 4000) {
      res.status(400).json({ error: 'メッセージは4000文字以内で入力してください。' });
      return;
    }

    const isMember = store.roomMembers.some((m) => m.roomId === roomId && m.userId === me.userId);
    if (!isMember) {
      res.status(403).json({ error: 'このルームへ送信する権限がありません。' });
      return;
    }

    const now = nowIso();
    const msg: StoredMessage = {
      messageId: makeId('msg'),
      roomId,
      senderId: me.userId,
      text: cleanText,
      attachment: hasAttachment
        ? {
            url: String(rawAtt.url),
            name: String(rawAtt.name || 'file'),
            mime: String(rawAtt.mime || 'application/octet-stream'),
            size: Number(rawAtt.size || 0),
          }
        : null,
      readBy: [{ userId: me.userId, readAt: now }],
      createdAt: now,
    };
    store.messages.push(msg);

    const room = store.rooms.find((r) => r.roomId === roomId);
    if (room) room.updatedAt = now;
    saveStore();

    res.status(201).json({ ok: true, messageId: msg.messageId });
  });

  app.get('/api/workspace', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    const activeRoomId = String(req.query.activeRoomId || '').trim();
    const markRead = req.query.markRead === '1' || req.query.markRead === 'true';

    const myRoomIds = new Set(
      store.roomMembers.filter((m) => m.userId === me.userId).map((m) => m.roomId)
    );

    if (activeRoomId && markRead && myRoomIds.has(activeRoomId)) {
      markRoomAsReadInternal(me.userId, activeRoomId);
    }

    const usersMap = new Map(store.users.map((u) => [u.userId, toPublicUser(u)]));

    const rooms = store.rooms
      .filter((rm) => myRoomIds.has(rm.roomId))
      .map((rm) => {
        const members = store.roomMembers
          .filter((mb) => mb.roomId === rm.roomId)
          .map((mb) => {
            const u = usersMap.get(mb.userId);
            return u
              ? {
                  userId: u.userId,
                  handle: u.handle,
                  displayName: u.displayName,
                  role: mb.role,
                }
              : null;
          })
          .filter((m): m is NonNullable<typeof m> => m !== null);

        const roomMessages = store.messages.filter((m) => m.roomId === rm.roomId);
        const lastMsg = roomMessages.length > 0 ? roomMessages[roomMessages.length - 1] : null;
        const unreadCount = roomMessages.filter(
          (m) => m.senderId !== me.userId && !m.readBy.some((r) => r.userId === me.userId)
        ).length;

        let displayTitle = rm.name;
        if (rm.type === 'dm') {
          const peer = members.find((mb) => mb.userId !== me.userId);
          displayTitle = peer ? peer.displayName : 'ダイレクトメッセージ';
        }

        return {
          roomId: rm.roomId,
          type: rm.type,
          name: displayTitle,
          members,
          unreadCount,
          lastMessageText: lastMsg
            ? lastMsg.text || (lastMsg.attachment ? `添付ファイル: ${lastMsg.attachment.name}` : '')
            : '',
          lastMessageAt: lastMsg ? lastMsg.createdAt : rm.updatedAt || rm.createdAt,
        };
      })
      .sort((a, b) => (a.lastMessageAt < b.lastMessageAt ? 1 : -1));

    const activeMessages =
      activeRoomId && myRoomIds.has(activeRoomId)
        ? store.messages
            .filter((m) => m.roomId === activeRoomId)
            .map((m) => {
              const sender = usersMap.get(m.senderId) || {
                userId: m.senderId,
                handle: 'unknown',
                displayName: '不明なユーザー',
              };
              return {
                messageId: m.messageId,
                roomId: m.roomId,
                senderId: m.senderId,
                senderName: sender.displayName,
                senderHandle: sender.handle,
                text: m.text,
                attachment: m.attachment,
                readBy: m.readBy.map((r) => ({
                  userId: r.userId,
                  displayName: usersMap.get(r.userId)?.displayName || 'ユーザー',
                  readAt: r.readAt,
                })),
                createdAt: m.createdAt,
              };
            })
        : [];

    res.json({
      me: toPublicUser(me),
      rooms,
      messages: activeMessages,
      friendsData: buildFriendsData(me.userId),
    });
  });

  /* ---------------- Kanseihin GAS Source Export ---------------- */
  app.get('/api/kanseihin', (_req, res) => {
    try {
      const codeGs = fs.readFileSync(path.join(KANSEIHIN_DIR, 'Code.gs'), 'utf8');
      const indexHtml = fs.readFileSync(path.join(KANSEIHIN_DIR, 'Index.html'), 'utf8');
      const readmeMd = fs.readFileSync(path.join(KANSEIHIN_DIR, 'README.md'), 'utf8');
      res.json({ codeGs, indexHtml, readmeMd });
    } catch {
      res.status(404).json({ error: 'kanseihinフォルダ内のファイルが見つかりません。' });
    }
  });

  /* ---------------- Vite / Static Serving ---------------- */
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MonoChat server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
