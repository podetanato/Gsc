import React, { useMemo, useState } from 'react';
import { Code2, LogOut, MessageSquarePlus, Settings, Users } from 'lucide-react';
import type { FriendsData, PublicUser, RoomSummary, UserSearchResult } from '../types/chat';
import { countTotalUnread, filterAndSortRooms, formatTimeJa } from '../utils/chatLogic';

interface SidebarProps {
  me: PublicUser;
  rooms: RoomSummary[];
  friendsData: FriendsData;
  searchResults: UserSearchResult[];
  activeRoomId: string | null;
  sidebarTab: 'chats' | 'friends';
  userQuery: string;
  onChangeTab: (tab: 'chats' | 'friends') => void;
  onSelectRoom: (roomId: string) => void;
  onUserQueryChange: (q: string) => void;
  onSendFriendRequest: (targetUserId: string) => Promise<void>;
  onRespondRequest: (requestId: string, accept: boolean) => Promise<void>;
  onStartDm: (friendUserId: string) => Promise<void>;
  onOpenCreateGroup: () => void;
  onOpenProfile: () => void;
  onOpenGasModal: () => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  me,
  rooms,
  friendsData,
  searchResults,
  activeRoomId,
  sidebarTab,
  userQuery,
  onChangeTab,
  onSelectRoom,
  onUserQueryChange,
  onSendFriendRequest,
  onRespondRequest,
  onStartDm,
  onOpenCreateGroup,
  onOpenProfile,
  onOpenGasModal,
  onLogout,
}) => {
  const [roomQuery, setRoomQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleRooms = useMemo(() => filterAndSortRooms(rooms, roomQuery), [rooms, roomQuery]);
  const totalUnread = useMemo(() => countTotalUnread(rooms), [rooms]);
  const incomingCount = friendsData.incomingRequests.length;

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <aside className="flex flex-col h-full bg-zinc-50 border-r border-zinc-200 min-w-0">
      <div className="px-5 py-4 bg-white border-b border-zinc-200 flex items-center justify-between gap-3">
        <div className="text-base font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0">
          MonoChat
        </div>
        <button
          type="button"
          onClick={onOpenCreateGroup}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-900 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>グループ作成</span>
        </button>
      </div>

      <div
        className="grid grid-cols-2 gap-1 px-4 py-2.5 bg-white border-b border-zinc-200"
        role="tablist"
        aria-label="サイドバー切り替え"
      >
        <button
          type="button"
          role="tab"
          aria-selected={sidebarTab === 'chats'}
          onClick={() => onChangeTab('chats')}
          className={`py-1.5 px-3 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
            sidebarTab === 'chats'
              ? 'bg-zinc-950 text-white'
              : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
          }`}
        >
          トーク{totalUnread > 0 ? ` (${totalUnread})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sidebarTab === 'friends'}
          onClick={() => onChangeTab('friends')}
          className={`py-1.5 px-3 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
            sidebarTab === 'friends'
              ? 'bg-zinc-950 text-white'
              : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
          }`}
        >
          <Users className="w-3.5 h-3.5" aria-hidden="true" />
          <span>友達{incomingCount > 0 ? ` (${incomingCount})` : ''}</span>
        </button>
      </div>

      {sidebarTab === 'chats' ? (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="px-4 pt-3 pb-2">
            <label htmlFor="room-search" className="sr-only">
              トークを検索
            </label>
            <input
              id="room-search"
              type="search"
              value={roomQuery}
              onChange={(e) => setRoomQuery(e.target.value)}
              placeholder="トークを検索"
              className="w-full px-3 py-2 text-[13px] bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-950 transition-colors"
            />
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5" data-testid="room-list">
            {visibleRooms.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-zinc-500">
                該当するトークがありません
              </div>
            ) : (
              visibleRooms.map((room) => {
                const isActive = room.roomId === activeRoomId;
                const initial = room.name ? room.name.slice(0, 1) : '#';
                return (
                  <button
                    key={room.roomId}
                    type="button"
                    onClick={() => onSelectRoom(room.roomId)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-3 transition-colors ${
                      isActive
                        ? 'bg-white border border-zinc-200 shadow-2xs'
                        : 'hover:bg-zinc-100 border border-transparent'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg border border-zinc-200 bg-white flex items-center justify-center text-[13px] font-semibold text-zinc-900 shrink-0">
                      {initial}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[13px] font-semibold text-zinc-950 truncate">
                          {room.name}
                        </span>
                        <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                          {formatTimeJa(room.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="text-xs text-zinc-500 truncate">
                          {room.type === 'group' ? 'グループ · ' : ''}
                          {room.lastMessageText || 'メッセージはまだありません'}
                        </span>
                        {room.unreadCount > 0 && (
                          <span
                            className="text-xs font-bold text-zinc-950 tabular-nums shrink-0"
                            aria-label={`未読 ${room.unreadCount}件`}
                          >
                            {room.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="px-4 pt-3 pb-2">
            <label htmlFor="user-search" className="sr-only">
              IDまたは名前でユーザー検索
            </label>
            <input
              id="user-search"
              type="search"
              value={userQuery}
              onChange={(e) => onUserQueryChange(e.target.value)}
              placeholder="IDまたは名前でユーザー検索"
              className="w-full px-3 py-2 text-[13px] bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-950 transition-colors"
            />
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-4">
            {friendsData.incomingRequests.length > 0 && (
              <div>
                <div className="px-1 py-1 text-[11px] font-semibold text-zinc-500">
                  届いている友達申請
                </div>
                <div className="space-y-1">
                  {friendsData.incomingRequests.map((req) => (
                    <div
                      key={req.requestId}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-zinc-200"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-zinc-950 truncate">
                          {req.user.displayName}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 truncate">
                          @{req.user.handle}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === req.requestId}
                          onClick={() =>
                            runAction(req.requestId, () => onRespondRequest(req.requestId, true))
                          }
                          aria-label={`${req.user.displayName}の申請を承認`}
                          className="px-2.5 py-1 text-xs font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800 transition-colors whitespace-nowrap"
                        >
                          承認
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.requestId}
                          onClick={() =>
                            runAction(req.requestId, () => onRespondRequest(req.requestId, false))
                          }
                          aria-label={`${req.user.displayName}の申請を辞退`}
                          className="px-2.5 py-1 text-xs font-medium border border-zinc-200 bg-white text-zinc-700 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap"
                        >
                          辞退
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="px-1 py-1 text-[11px] font-semibold text-zinc-500 tabular-nums">
                友達 ({friendsData.friends.length})
              </div>
              {friendsData.friends.length === 0 ? (
                <div className="px-2 py-3 text-xs text-zinc-500">
                  下のユーザー検索から友達申請できます
                </div>
              ) : (
                <div className="space-y-1">
                  {friendsData.friends.map((friend) => (
                    <div
                      key={friend.userId}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-100 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-zinc-950 truncate">
                          {friend.displayName}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 truncate">
                          @{friend.handle}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === friend.userId}
                        onClick={() => runAction(friend.userId, () => onStartDm(friend.userId))}
                        aria-label={`${friend.displayName}とDMを開く`}
                        className="px-3 py-1.5 text-xs font-medium border border-zinc-200 bg-white text-zinc-900 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        DM
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="px-1 py-1 text-[11px] font-semibold text-zinc-500">
                ユーザー検索
              </div>
              {(() => {
                const displayUsers = userQuery.trim()
                  ? searchResults
                  : searchResults.filter(
                      (u) => u.relationStatus === 'none' || u.relationStatus === 'pending_sent'
                    );
                if (displayUsers.length === 0) {
                  return (
                    <div className="px-2 py-3 text-xs text-zinc-500">
                      {userQuery.trim()
                        ? '該当するユーザーが見つかりません'
                        : '他のユーザーは登録されていません'}
                    </div>
                  );
                }
                return (
                  <div className="space-y-1">
                    {displayUsers.map((user) => (
                      <div
                        key={user.userId}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-100 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-zinc-950 truncate">
                            {user.displayName}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-500 truncate">
                            @{user.handle}
                          </div>
                        </div>
                        <div className="shrink-0">
                          {user.relationStatus === 'accepted' && (
                            <button
                              type="button"
                              disabled={busyId === user.userId}
                              onClick={() => runAction(user.userId, () => onStartDm(user.userId))}
                              aria-label={`${user.displayName}とDMを開く`}
                              className="px-3 py-1.5 text-xs font-medium border border-zinc-200 bg-white text-zinc-900 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap"
                            >
                              DM
                            </button>
                          )}
                          {user.relationStatus === 'pending_sent' && (
                            <span className="text-xs text-zinc-500 px-2">申請済み</span>
                          )}
                          {user.relationStatus === 'pending_received' && user.requestId && (
                            <button
                              type="button"
                              disabled={busyId === user.requestId}
                              onClick={() =>
                                runAction(user.requestId!, () =>
                                  onRespondRequest(user.requestId!, true)
                                )
                              }
                              aria-label={`${user.displayName}の申請を承認`}
                              className="px-2.5 py-1 text-xs font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800 transition-colors whitespace-nowrap"
                            >
                              承認
                            </button>
                          )}
                          {user.relationStatus === 'none' && (
                            <button
                              type="button"
                              disabled={busyId === user.userId}
                              onClick={() =>
                                runAction(user.userId, () => onSendFriendRequest(user.userId))
                              }
                              aria-label={`${user.displayName}に友達申請する`}
                              className="px-2.5 py-1 text-xs font-medium border border-zinc-200 bg-white text-zinc-900 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap"
                            >
                              申請する
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      <div className="px-4 py-3 bg-white border-t border-zinc-200 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-zinc-950 truncate">{me.displayName}</div>
          <div className="text-[11px] font-mono text-zinc-500 truncate">@{me.handle}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenGasModal}
            aria-label="GAS完成品コードを見る"
            title="GAS完成品コード (kanseihin)"
            className="p-2 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 rounded-lg transition-colors"
          >
            <Code2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="アカウント設定"
            title="アカウント設定"
            className="p-2 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 rounded-lg transition-colors"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="ログアウト"
            title="ログアウト"
            className="p-2 text-zinc-600 hover:text-red-600 hover:bg-zinc-100 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
};
