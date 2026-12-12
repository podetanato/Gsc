/**
 * Minimal White Gothic Chat App — Google Apps Script Backend
 *
 * Spreadsheet連携によるチャットアプリ用サーバーサイドスクリプト
 * 機能: アカウント / 友達 / DM / グループチャット / Catboxファイルアップロード / 既読
 */

const SHEET_NAMES = {
  USERS: 'Users',
  FRIENDS: 'Friends',
  ROOMS: 'Rooms',
  ROOM_MEMBERS: 'RoomMembers',
  MESSAGES: 'Messages',
};

const SESSION_TTL_SECONDS = 21600; // 6時間
const CATBOX_API_URL = 'https://catbox.moe/user/api.php';
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // GAS UrlFetchApp上限に配慮し25MB

/**
 * Webアプリ エントリーポイント
 */
function doGet() {
  ensureSheetsInitialized_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('MonoChat — ミニマルチャット')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * 紐づくスプレッドシートを取得（スタンドアロン運用の場合はスクリプトプロパティのIDを使用）
 */
function getSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return ss;

  var props = PropertiesService.getScriptProperties();
  var storedId = props.getProperty('CHAT_SPREADSHEET_ID');
  if (storedId) {
    try {
      return SpreadsheetApp.openById(storedId);
    } catch (e) {
      // IDが無効なら新規作成へフォールバック
    }
  }
  var created = SpreadsheetApp.create('MonoChat_Database');
  props.setProperty('CHAT_SPREADSHEET_ID', created.getId());
  return created;
}

/**
 * 初回起動時に必要なシートとヘッダー行を自動生成する
 */
function setupSheets() {
  ensureSheetsInitialized_();
  return { ok: true, spreadsheetUrl: getSpreadsheet_().getUrl() };
}

function ensureSheetsInitialized_() {
  var ss = getSpreadsheet_();
  var schemas = [
    {
      name: SHEET_NAMES.USERS,
      headers: ['userId', 'handle', 'displayName', 'passwordHash', 'salt', 'createdAt'],
    },
    {
      name: SHEET_NAMES.FRIENDS,
      headers: ['id', 'fromUserId', 'toUserId', 'status', 'createdAt', 'updatedAt'],
    },
    {
      name: SHEET_NAMES.ROOMS,
      headers: ['roomId', 'type', 'name', 'createdBy', 'createdAt', 'updatedAt'],
    },
    {
      name: SHEET_NAMES.ROOM_MEMBERS,
      headers: ['id', 'roomId', 'userId', 'role', 'lastReadAt', 'joinedAt'],
    },
    {
      name: SHEET_NAMES.MESSAGES,
      headers: [
        'messageId',
        'roomId',
        'senderId',
        'text',
        'attachmentUrl',
        'attachmentName',
        'attachmentMime',
        'attachmentSize',
        'readByJson',
        'createdAt',
      ],
    },
  ];

  schemas.forEach(function (schema) {
    var sheet = ss.getSheetByName(schema.name);
    if (!sheet) {
      sheet = ss.insertSheet(schema.name);
      sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
      sheet.setFrozenRows(1);
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
      sheet.setFrozenRows(1);
    }
  });
}

/* ==========================================================================
 * ユーティリティ & 暗号化・セッション管理
 * ========================================================================== */

function generateId_(prefix) {
  return prefix + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function nowIso_() {
  return new Date().toISOString();
}

function hashPassword_(password, salt) {
  var raw = salt + ':' + password;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return digest
    .map(function (b) {
      var v = b < 0 ? b + 256 : b;
      return ('0' + v.toString(16)).slice(-2);
    })
    .join('');
}

function constantTimeEqual_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function createSession_(userId) {
  var token = Utilities.getUuid() + '-' + Utilities.getUuid();
  var cache = CacheService.getScriptCache();
  cache.put('sess_' + token, userId, SESSION_TTL_SECONDS);
  return token;
}

function requireUser_(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('認証が必要です。再ログインしてください。');
  }
  var cache = CacheService.getScriptCache();
  var userId = cache.get('sess_' + token);
  if (!userId) {
    throw new Error('セッションの有効期限が切れました。再ログインしてください。');
  }
  // スライディング延長
  cache.put('sess_' + token, userId, SESSION_TTL_SECONDS);

  var users = readSheetObjects_(SHEET_NAMES.USERS);
  var user = users.filter(function (u) {
    return u.userId === userId;
  })[0];
  if (!user) {
    throw new Error('ユーザーが見つかりません。');
  }
  return toPublicUser_(user);
}

function toPublicUser_(u) {
  return {
    userId: String(u.userId),
    handle: String(u.handle),
    displayName: String(u.displayName),
    createdAt: String(u.createdAt),
  };
}

function readSheetObjects_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0] && row[0] !== 0) continue;
    var obj = { _rowIndex: i + 1 };
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = row[j];
    }
    rows.push(obj);
  }
  return rows;
}

function appendSheetObject_(sheetName, obj) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    ensureSheetsInitialized_();
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
 * 1. アカウント機能
 * ========================================================================== */

function registerAccount(handle, displayName, password) {
  return withLock_(function () {
    var cleanHandle = String(handle || '').trim().toLowerCase();
    var cleanName = String(displayName || '').trim();
    var rawPassword = String(password || '');

    if (!/^[a-z0-9_]{3,20}$/.test(cleanHandle)) {
      throw new Error('ユーザーIDは3〜20文字の半角英小文字・数字・アンダースコアで入力してください。');
    }
    if (cleanName.length < 1 || cleanName.length > 30) {
      throw new Error('表示名は1〜30文字で入力してください。');
    }
    if (rawPassword.length < 6) {
      throw new Error('パスワードは6文字以上で入力してください。');
    }

    var users = readSheetObjects_(SHEET_NAMES.USERS);
    var exists = users.some(function (u) {
      return String(u.handle).toLowerCase() === cleanHandle;
    });
    if (exists) {
      throw new Error('このユーザーIDは既に使用されています。');
    }

    var salt = Utilities.getUuid().replace(/-/g, '');
    var passwordHash = hashPassword_(rawPassword, salt);
    var user = {
      userId: generateId_('usr'),
      handle: cleanHandle,
      displayName: cleanName,
      passwordHash: passwordHash,
      salt: salt,
      createdAt: nowIso_(),
    };
    appendSheetObject_(SHEET_NAMES.USERS, user);

    var token = createSession_(user.userId);
    return { token: token, user: toPublicUser_(user) };
  });
}

function loginAccount(handle, password) {
  ensureSheetsInitialized_();
  var cleanHandle = String(handle || '').trim().toLowerCase();
  var rawPassword = String(password || '');

  var users = readSheetObjects_(SHEET_NAMES.USERS);
  var user = users.filter(function (u) {
    return String(u.handle).toLowerCase() === cleanHandle;
  })[0];

  if (!user) {
    throw new Error('ユーザーIDまたはパスワードが正しくありません。');
  }
  var computed = hashPassword_(rawPassword, String(user.salt));
  if (!constantTimeEqual_(computed, String(user.passwordHash))) {
    throw new Error('ユーザーIDまたはパスワードが正しくありません。');
  }

  var token = createSession_(String(user.userId));
  return { token: token, user: toPublicUser_(user) };
}

function logoutAccount(token) {
  if (token) {
    CacheService.getScriptCache().remove('sess_' + token);
  }
  return { ok: true };
}

function getCurrentSession(token) {
  ensureSheetsInitialized_();
  var user = requireUser_(token);
  return { user: user };
}

function updateProfile(token, displayName) {
  return withLock_(function () {
    var me = requireUser_(token);
    var cleanName = String(displayName || '').trim();
    if (cleanName.length < 1 || cleanName.length > 30) {
      throw new Error('表示名は1〜30文字で入力してください。');
    }
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
    var users = readSheetObjects_(SHEET_NAMES.USERS);
    var target = users.filter(function (u) {
      return u.userId === me.userId;
    })[0];
    if (!target) throw new Error('ユーザーが見つかりません。');

    sheet.getRange(target._rowIndex, 3).setValue(cleanName);
    me.displayName = cleanName;
    return { user: me };
  });
}

/* ==========================================================================
 * 2. 友達機能
 * ========================================================================== */

function searchUsers(token, query) {
  var me = requireUser_(token);
  var q = String(query || '').trim().toLowerCase();
  var users = readSheetObjects_(SHEET_NAMES.USERS);
  var relations = readSheetObjects_(SHEET_NAMES.FRIENDS);

  return users
    .filter(function (u) {
      if (u.userId === me.userId) return false;
      if (!q) return true;
      return (
        String(u.handle).toLowerCase().indexOf(q) !== -1 ||
        String(u.displayName).toLowerCase().indexOf(q) !== -1
      );
    })
    .slice(0, 30)
    .map(function (u) {
      var rel = relations.filter(function (r) {
        return (
          (r.fromUserId === me.userId && r.toUserId === u.userId) ||
          (r.fromUserId === u.userId && r.toUserId === me.userId)
        );
      })[0];

      var relationStatus = 'none';
      var requestId = null;
      if (rel) {
        requestId = rel.id;
        if (rel.status === 'accepted') {
          relationStatus = 'accepted';
        } else if (rel.fromUserId === me.userId) {
          relationStatus = 'pending_sent';
        } else {
          relationStatus = 'pending_received';
        }
      }
      return {
        userId: String(u.userId),
        handle: String(u.handle),
        displayName: String(u.displayName),
        relationStatus: relationStatus,
        requestId: requestId,
      };
    });
}

function sendFriendRequest(token, targetUserId) {
  return withLock_(function () {
    var me = requireUser_(token);
    if (!targetUserId || targetUserId === me.userId) {
      throw new Error('不正な対象ユーザーです。');
    }

    var users = readSheetObjects_(SHEET_NAMES.USERS);
    var targetExists = users.some(function (u) {
      return u.userId === targetUserId;
    });
    if (!targetExists) {
      throw new Error('対象ユーザーが存在しません。');
    }

    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(SHEET_NAMES.FRIENDS);
    var relations = readSheetObjects_(SHEET_NAMES.FRIENDS);

    var existing = relations.filter(function (r) {
      return (
        (r.fromUserId === me.userId && r.toUserId === targetUserId) ||
        (r.fromUserId === targetUserId && r.toUserId === me.userId)
      );
    })[0];

    if (existing) {
      if (existing.status === 'accepted') {
        throw new Error('既に友達です。');
      }
      if (existing.fromUserId === me.userId) {
        throw new Error('既に友達申請を送信済みです。');
      }
      // 相手からの申請が既にあれば相互承認する
      sheet.getRange(existing._rowIndex, 4).setValue('accepted');
      sheet.getRange(existing._rowIndex, 6).setValue(nowIso_());
      return { status: 'accepted', id: existing.id };
    }

    var now = nowIso_();
    var record = {
      id: generateId_('fr'),
      fromUserId: me.userId,
      toUserId: targetUserId,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    appendSheetObject_(SHEET_NAMES.FRIENDS, record);
    return { status: 'pending', id: record.id };
  });
}

function respondFriendRequest(token, requestId, accept) {
  return withLock_(function () {
    var me = requireUser_(token);
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(SHEET_NAMES.FRIENDS);
    var relations = readSheetObjects_(SHEET_NAMES.FRIENDS);

    var req = relations.filter(function (r) {
      return r.id === requestId;
    })[0];
    if (!req) {
      throw new Error('申請が見つかりません。');
    }
    if (req.toUserId !== me.userId && req.fromUserId !== me.userId) {
      throw new Error('権限がありません。');
    }

    if (accept) {
      if (req.toUserId !== me.userId) {
        throw new Error('受信した申請のみ承認できます。');
      }
      sheet.getRange(req._rowIndex, 4).setValue('accepted');
      sheet.getRange(req._rowIndex, 6).setValue(nowIso_());
      return { ok: true, status: 'accepted' };
    } else {
      sheet.deleteRow(req._rowIndex);
      return { ok: true, status: 'removed' };
    }
  });
}

function getFriendsData_(meId, usersMap, relations) {
  var friends = [];
  var incomingRequests = [];
  var outgoingRequests = [];

  relations.forEach(function (r) {
    if (r.status === 'accepted') {
      var friendId = r.fromUserId === meId ? r.toUserId : r.toUserId === meId ? r.fromUserId : null;
      if (friendId && usersMap[friendId]) {
        friends.push(usersMap[friendId]);
      }
    } else if (r.status === 'pending') {
      if (r.toUserId === meId && usersMap[r.fromUserId]) {
        incomingRequests.push({
          requestId: r.id,
          user: usersMap[r.fromUserId],
          createdAt: r.createdAt,
        });
      } else if (r.fromUserId === meId && usersMap[r.toUserId]) {
        outgoingRequests.push({
          requestId: r.id,
          user: usersMap[r.toUserId],
          createdAt: r.createdAt,
        });
      }
    }
  });

  return {
    friends: friends,
    incomingRequests: incomingRequests,
    outgoingRequests: outgoingRequests,
  };
}

/* ==========================================================================
 * 3. DM & グループチャット機能
 * ========================================================================== */

function openOrCreateDm(token, friendUserId) {
  return withLock_(function () {
    var me = requireUser_(token);
    if (!friendUserId || friendUserId === me.userId) {
      throw new Error('不正な相手ユーザーです。');
    }

    var relations = readSheetObjects_(SHEET_NAMES.FRIENDS);
    var isFriend = relations.some(function (r) {
      return (
        r.status === 'accepted' &&
        ((r.fromUserId === me.userId && r.toUserId === friendUserId) ||
          (r.fromUserId === friendUserId && r.toUserId === me.userId))
      );
    });
    if (!isFriend) {
      throw new Error('友達になってからDMを開始できます。');
    }

    var rooms = readSheetObjects_(SHEET_NAMES.ROOMS);
    var members = readSheetObjects_(SHEET_NAMES.ROOM_MEMBERS);

    // 既存のDMルームを探す
    var dmRooms = rooms.filter(function (rm) {
      return rm.type === 'dm';
    });
    for (var i = 0; i < dmRooms.length; i++) {
      var rm = dmRooms[i];
      var rmMemberIds = members
        .filter(function (m) {
          return m.roomId === rm.roomId;
        })
        .map(function (m) {
          return m.userId;
        });
      if (
        rmMemberIds.length === 2 &&
        rmMemberIds.indexOf(me.userId) !== -1 &&
        rmMemberIds.indexOf(friendUserId) !== -1
      ) {
        return { roomId: rm.roomId };
      }
    }

    // 新規DMルームを作成
    var now = nowIso_();
    var roomId = generateId_('dm');
    appendSheetObject_(SHEET_NAMES.ROOMS, {
      roomId: roomId,
      type: 'dm',
      name: '',
      createdBy: me.userId,
      createdAt: now,
      updatedAt: now,
    });
    appendSheetObject_(SHEET_NAMES.ROOM_MEMBERS, {
      id: generateId_('rm'),
      roomId: roomId,
      userId: me.userId,
      role: 'member',
      lastReadAt: now,
      joinedAt: now,
    });
    appendSheetObject_(SHEET_NAMES.ROOM_MEMBERS, {
      id: generateId_('rm'),
      roomId: roomId,
      userId: friendUserId,
      role: 'member',
      lastReadAt: now,
      joinedAt: now,
    });

    return { roomId: roomId };
  });
}

function createGroupRoom(token, groupName, memberUserIds) {
  return withLock_(function () {
    var me = requireUser_(token);
    var cleanName = String(groupName || '').trim();
    if (cleanName.length < 1 || cleanName.length > 40) {
      throw new Error('グループ名は1〜40文字で入力してください。');
    }
    if (!Array.isArray(memberUserIds) || memberUserIds.length < 1) {
      throw new Error('グループに追加するメンバーを1名以上選択してください。');
    }

    var uniqueIds = [me.userId];
    memberUserIds.forEach(function (uid) {
      if (uid && uniqueIds.indexOf(uid) === -1) uniqueIds.push(uid);
    });

    var users = readSheetObjects_(SHEET_NAMES.USERS);
    var validSet = {};
    users.forEach(function (u) {
      validSet[u.userId] = true;
    });
    uniqueIds.forEach(function (uid) {
      if (!validSet[uid]) throw new Error('無効なメンバーが含まれています。');
    });

    var now = nowIso_();
    var roomId = generateId_('grp');
    appendSheetObject_(SHEET_NAMES.ROOMS, {
      roomId: roomId,
      type: 'group',
      name: cleanName,
      createdBy: me.userId,
      createdAt: now,
      updatedAt: now,
    });

    uniqueIds.forEach(function (uid) {
      appendSheetObject_(SHEET_NAMES.ROOM_MEMBERS, {
        id: generateId_('rm'),
        roomId: roomId,
        userId: uid,
        role: uid === me.userId ? 'owner' : 'member',
        lastReadAt: now,
        joinedAt: now,
      });
    });

    return { roomId: roomId };
  });
}

function addGroupMembers(token, roomId, userIds) {
  return withLock_(function () {
    var me = requireUser_(token);
    var rooms = readSheetObjects_(SHEET_NAMES.ROOMS);
    var room = rooms.filter(function (r) {
      return r.roomId === roomId && r.type === 'group';
    })[0];
    if (!room) throw new Error('グループが見つかりません。');

    var members = readSheetObjects_(SHEET_NAMES.ROOM_MEMBERS).filter(function (m) {
      return m.roomId === roomId;
    });
    var isMember = members.some(function (m) {
      return m.userId === me.userId;
    });
    if (!isMember) throw new Error('このグループのメンバーではありません。');

    var existingSet = {};
    members.forEach(function (m) {
      existingSet[m.userId] = true;
    });

    var now = nowIso_();
    (userIds || []).forEach(function (uid) {
      if (uid && !existingSet[uid]) {
        appendSheetObject_(SHEET_NAMES.ROOM_MEMBERS, {
          id: generateId_('rm'),
          roomId: roomId,
          userId: uid,
          role: 'member',
          lastReadAt: now,
          joinedAt: now,
        });
        existingSet[uid] = true;
      }
    });

    return { ok: true };
  });
}

function leaveGroupRoom(token, roomId) {
  return withLock_(function () {
    var me = requireUser_(token);
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(SHEET_NAMES.ROOM_MEMBERS);
    var members = readSheetObjects_(SHEET_NAMES.ROOM_MEMBERS);
    var mine = members.filter(function (m) {
      return m.roomId === roomId && m.userId === me.userId;
    })[0];
    if (!mine) throw new Error('参加しているグループではありません。');

    sheet.deleteRow(mine._rowIndex);
    return { ok: true };
  });
}

/* ==========================================================================
 * 4. Catbox ファイル・画像アップロード機能
 * ========================================================================== */

function uploadFileToCatbox(token, fileName, mimeType, base64Data) {
  requireUser_(token);
  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('ファイルデータが空です。');
  }

  var cleanBase64 = base64Data.indexOf(',') !== -1 ? base64Data.split(',')[1] : base64Data;
  var bytes = Utilities.base64Decode(cleanBase64);
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error('ファイルサイズは25MB以下にしてください。');
  }

  var safeName = String(fileName || 'file').replace(/[^\w.\-\u3040-\u30FF\u4E00-\u9FFF]/g, '_');
  var blob = Utilities.newBlob(bytes, mimeType || 'application/octet-stream', safeName);
  var userhash = PropertiesService.getScriptProperties().getProperty('CATBOX_USERHASH');
  var payload = {
    reqtype: 'fileupload',
    fileToUpload: blob,
  };
  if (userhash) {
    payload.userhash = String(userhash).trim();
  }

  var response = UrlFetchApp.fetch(CATBOX_API_URL, {
    method: 'post',
    payload: payload,
    muteHttpExceptions: true,
  });

  var code = response.getResponseCode();
  var body = String(response.getContentText() || '').trim();
  if (code !== 200 || body.indexOf('https://') !== 0) {
    throw new Error('Catboxへのアップロードに失敗しました (' + code + '): ' + body);
  }

  return {
    url: body,
    name: safeName,
    mime: mimeType || 'application/octet-stream',
    size: bytes.length,
  };
}

/* ==========================================================================
 * 5. メッセージ送信 & 既読機能 & ワークスペース同期
 * ========================================================================== */

function sendMessage(token, roomId, text, attachment) {
  return withLock_(function () {
    var me = requireUser_(token);
    var cleanText = String(text || '').trim();
    var hasAttachment = attachment && typeof attachment.url === 'string' && attachment.url.indexOf('https://') === 0;

    if (!cleanText && !hasAttachment) {
      throw new Error('メッセージまたはファイルを入力してください。');
    }
    if (cleanText.length > 4000) {
      throw new Error('メッセージは4000文字以内で入力してください。');
    }

    var members = readSheetObjects_(SHEET_NAMES.ROOM_MEMBERS);
    var isMember = members.some(function (m) {
      return m.roomId === roomId && m.userId === me.userId;
    });
    if (!isMember) {
      throw new Error('このルームへ送信する権限がありません。');
    }

    var now = nowIso_();
    var message = {
      messageId: generateId_('msg'),
      roomId: roomId,
      senderId: me.userId,
      text: cleanText,
      attachmentUrl: hasAttachment ? attachment.url : '',
      attachmentName: hasAttachment ? String(attachment.name || 'file') : '',
      attachmentMime: hasAttachment ? String(attachment.mime || 'application/octet-stream') : '',
      attachmentSize: hasAttachment ? Number(attachment.size || 0) : '',
      readByJson: JSON.stringify([{ userId: me.userId, readAt: now }]),
      createdAt: now,
    };
    appendSheetObject_(SHEET_NAMES.MESSAGES, message);

    // ルームのupdatedAtを更新
    var ss = getSpreadsheet_();
    var roomSheet = ss.getSheetByName(SHEET_NAMES.ROOMS);
    var rooms = readSheetObjects_(SHEET_NAMES.ROOMS);
    var targetRoom = rooms.filter(function (r) {
      return r.roomId === roomId;
    })[0];
    if (targetRoom) {
      roomSheet.getRange(targetRoom._rowIndex, 6).setValue(now);
    }

    return { ok: true, messageId: message.messageId };
  });
}

function markRoomAsRead_(meId, roomId, allMessages, allMembers) {
  var ss = getSpreadsheet_();
  var msgSheet = ss.getSheetByName(SHEET_NAMES.MESSAGES);
  var memberSheet = ss.getSheetByName(SHEET_NAMES.ROOM_MEMBERS);
  var now = nowIso_();
  var changed = false;

  allMessages.forEach(function (m) {
    if (m.roomId !== roomId) return;
    if (m.senderId === meId) return;

    var readBy = parseReadBy_(m.readByJson);
    var alreadyRead = readBy.some(function (entry) {
      return entry.userId === meId;
    });
    if (!alreadyRead) {
      readBy.push({ userId: meId, readAt: now });
      var jsonStr = JSON.stringify(readBy);
      m.readByJson = jsonStr;
      msgSheet.getRange(m._rowIndex, 9).setValue(jsonStr);
      changed = true;
    }
  });

  var myMembership = allMembers.filter(function (mb) {
    return mb.roomId === roomId && mb.userId === meId;
  })[0];
  if (myMembership && changed) {
    memberSheet.getRange(myMembership._rowIndex, 5).setValue(now);
  }
}

function markRoomAsRead(token, roomId) {
  return withLock_(function () {
    var me = requireUser_(token);
    var allMembers = readSheetObjects_(SHEET_NAMES.ROOM_MEMBERS);
    var isMember = allMembers.some(function (m) {
      return m.roomId === roomId && m.userId === me.userId;
    });
    if (!isMember) throw new Error('権限がありません。');

    var allMessages = readSheetObjects_(SHEET_NAMES.MESSAGES);
    markRoomAsRead_(me.userId, roomId, allMessages, allMembers);
    return { ok: true };
  });
}

function parseReadBy_(raw) {
  if (!raw) return [];
  try {
    var parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/**
 * メイン同期API: ルーム一覧・友達状態・選択中ルームのメッセージを一括取得し、必要なら既読化する
 */
function syncWorkspace(token, activeRoomId, markActiveAsRead) {
  ensureSheetsInitialized_();
  var me = requireUser_(token);

  var allUsers = readSheetObjects_(SHEET_NAMES.USERS);
  var usersMap = {};
  allUsers.forEach(function (u) {
    usersMap[u.userId] = toPublicUser_(u);
  });

  var relations = readSheetObjects_(SHEET_NAMES.FRIENDS);
  var allRooms = readSheetObjects_(SHEET_NAMES.ROOMS);
  var allMembers = readSheetObjects_(SHEET_NAMES.ROOM_MEMBERS);
  var allMessages = readSheetObjects_(SHEET_NAMES.MESSAGES);

  // 選択中ルームの未読を既読にする（ロックは変更が必要な場合のみ取得）
  if (activeRoomId && markActiveAsRead) {
    var hasUnreadInActive = allMessages.some(function (m) {
      if (m.roomId !== activeRoomId || m.senderId === me.userId) return false;
      var readBy = parseReadBy_(m.readByJson);
      return !readBy.some(function (r) {
        return r.userId === me.userId;
      });
    });
    if (hasUnreadInActive) {
      withLock_(function () {
        var freshMessages = readSheetObjects_(SHEET_NAMES.MESSAGES);
        var freshMembers = readSheetObjects_(SHEET_NAMES.ROOM_MEMBERS);
        markRoomAsRead_(me.userId, activeRoomId, freshMessages, freshMembers);
        allMessages = freshMessages;
      });
    }
  }

  var myRoomIds = {};
  allMembers.forEach(function (mb) {
    if (mb.userId === me.userId) myRoomIds[mb.roomId] = true;
  });

  var roomSummaries = allRooms
    .filter(function (rm) {
      return !!myRoomIds[rm.roomId];
    })
    .map(function (rm) {
      var members = allMembers
        .filter(function (mb) {
          return mb.roomId === rm.roomId;
        })
        .map(function (mb) {
          var u = usersMap[mb.userId];
          return u
            ? {
                userId: u.userId,
                handle: u.handle,
                displayName: u.displayName,
                role: mb.role,
              }
            : null;
        })
        .filter(Boolean);

      var roomMessages = allMessages.filter(function (m) {
        return m.roomId === rm.roomId;
      });
      var lastMsg = roomMessages.length > 0 ? roomMessages[roomMessages.length - 1] : null;
      var unreadCount = 0;
      roomMessages.forEach(function (m) {
        if (m.senderId === me.userId) return;
        var readBy = parseReadBy_(m.readByJson);
        if (!readBy.some(function (r) { return r.userId === me.userId; })) {
          unreadCount++;
        }
      });

      var displayTitle = rm.name;
      if (rm.type === 'dm') {
        var peer = members.filter(function (mb) {
          return mb.userId !== me.userId;
        })[0];
        displayTitle = peer ? peer.displayName : 'ダイレクトメッセージ';
      }

      return {
        roomId: rm.roomId,
        type: rm.type,
        name: displayTitle,
        members: members,
        unreadCount: unreadCount,
        lastMessageText: lastMsg
          ? lastMsg.text || (lastMsg.attachmentName ? '添付ファイル: ' + lastMsg.attachmentName : '')
          : '',
        lastMessageAt: lastMsg ? String(lastMsg.createdAt) : String(rm.updatedAt || rm.createdAt),
      };
    })
    .sort(function (a, b) {
      return a.lastMessageAt < b.lastMessageAt ? 1 : -1;
    });

  var activeMessages = [];
  if (activeRoomId && myRoomIds[activeRoomId]) {
    activeMessages = allMessages
      .filter(function (m) {
        return m.roomId === activeRoomId;
      })
      .map(function (m) {
        var sender = usersMap[m.senderId] || {
          userId: m.senderId,
          handle: 'unknown',
          displayName: '不明なユーザー',
        };
        var readBy = parseReadBy_(m.readByJson).map(function (r) {
          var u = usersMap[r.userId];
          return {
            userId: r.userId,
            displayName: u ? u.displayName : 'ユーザー',
            readAt: r.readAt,
          };
        });
        return {
          messageId: m.messageId,
          roomId: m.roomId,
          senderId: m.senderId,
          senderName: sender.displayName,
          senderHandle: sender.handle,
          text: String(m.text || ''),
          attachment: m.attachmentUrl
            ? {
                url: String(m.attachmentUrl),
                name: String(m.attachmentName || 'file'),
                mime: String(m.attachmentMime || ''),
                size: Number(m.attachmentSize || 0),
              }
            : null,
          readBy: readBy,
          createdAt: String(m.createdAt),
        };
      });
  }

  return {
    me: me,
    rooms: roomSummaries,
    messages: activeMessages,
    friendsData: getFriendsData_(me.userId, usersMap, relations),
  };
}
