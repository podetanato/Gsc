import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from './api/client';
import { AuthScreen } from './components/AuthScreen';
import { ChatThread } from './components/ChatThread';
import {
  CreateGroupModal,
  GasExportModal,
  GroupMembersModal,
  ImageLightbox,
  ProfileModal,
  ReadByModal,
} from './components/Modals';
import { Sidebar } from './components/Sidebar';
import type {
  AttachmentInfo,
  ChatMessage,
  FriendsData,
  KanseihinFiles,
  PublicUser,
  RoomSummary,
  UserSearchResult,
} from './types/chat';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ファイルの読み込みに失敗しました。'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [me, setMe] = useState<PublicUser | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [friendsData, setFriendsData] = useState<FriendsData>({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
  });
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'friends'>('chats');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [readByMessage, setReadByMessage] = useState<ChatMessage | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [gasModalOpen, setGasModalOpen] = useState(false);
  const [kanseihinFiles, setKanseihinFiles] = useState<KanseihinFiles | null>(null);

  const activeRoomRef = useRef<string | null>(null);
  activeRoomRef.current = activeRoomId;

  const syncWorkspace = useCallback(async (roomId: string | null, markRead: boolean) => {
    if (!apiClient.getToken()) return;
    try {
      const data = await apiClient.syncWorkspace(roomId, markRead);
      setMe(data.me);
      setRooms(data.rooms);
      setMessages(data.messages);
      setFriendsData(data.friendsData);
    } catch (err) {
      if (err instanceof Error && err.message.includes('ログイン')) {
        apiClient.setToken(null);
        setMe(null);
      }
    }
  }, []);

  const refreshSearch = useCallback(async (q: string) => {
    if (!apiClient.getToken()) return;
    const users = await apiClient.searchUsers(q);
    setSearchResults(users);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !me) {
      apiClient
        .demoLogin('sakura')
        .then((res) => {
          apiClient.setToken(res.token);
          setMe(res.user);
          return syncWorkspace(null, false);
        })
        .catch(() => {});
    }
  }, [me, syncWorkspace]);

  useEffect(() => {
    if (!me) return;
    const timer = window.setInterval(() => {
      void syncWorkspace(activeRoomRef.current, true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [me, syncWorkspace]);

  useEffect(() => {
    if (!me || sidebarTab !== 'friends') return;
    const timer = window.setTimeout(() => {
      void refreshSearch(userQuery);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [me, sidebarTab, userQuery, refreshSearch]);

  const handleOpenGasModal = async () => {
    setGasModalOpen(true);
    if (!kanseihinFiles) {
      try {
        const files = await apiClient.fetchKanseihinFiles();
        setKanseihinFiles(files);
      } catch {
        // Ignore if unavailable
      }
    }
  };

  const enterAfterAuth = async (token: string, user: PublicUser) => {
    apiClient.setToken(token);
    setMe(user);
    setActiveRoomId(null);
    setMobileChatOpen(false);
    setSidebarTab('chats');
    await syncWorkspace(null, false);
  };

  const handleLogin = async (handle: string, password: string) => {
    const res = await apiClient.login(handle, password);
    await enterAfterAuth(res.token, res.user);
  };

  const handleRegister = async (handle: string, displayName: string, password: string) => {
    const res = await apiClient.register(handle, displayName, password);
    await enterAfterAuth(res.token, res.user);
  };

  const handleDemoLogin = async (handle: 'sakura' | 'kenji' | 'aoi') => {
    const res = await apiClient.demoLogin(handle);
    await enterAfterAuth(res.token, res.user);
  };

  const handleLogout = async () => {
    await apiClient.logout();
    setMe(null);
    setRooms([]);
    setMessages([]);
    setActiveRoomId(null);
    setMobileChatOpen(false);
  };

  const handleSelectRoom = async (roomId: string) => {
    setActiveRoomId(roomId);
    setMobileChatOpen(true);
    await syncWorkspace(roomId, true);
  };

  const handleSendFriendRequest = async (targetUserId: string) => {
    await apiClient.sendFriendRequest(targetUserId);
    await Promise.all([refreshSearch(userQuery), syncWorkspace(activeRoomId, false)]);
  };

  const handleRespondRequest = async (requestId: string, accept: boolean) => {
    await apiClient.respondFriendRequest(requestId, accept);
    await Promise.all([refreshSearch(userQuery), syncWorkspace(activeRoomId, false)]);
  };

  const handleStartDm = async (friendUserId: string) => {
    const res = await apiClient.openOrCreateDm(friendUserId);
    setSidebarTab('chats');
    await handleSelectRoom(res.roomId);
  };

  const handleCreateGroup = async (name: string, memberUserIds: string[]) => {
    const res = await apiClient.createGroup(name, memberUserIds);
    setSidebarTab('chats');
    await handleSelectRoom(res.roomId);
  };

  const handleAddMembers = async (roomId: string, userIds: string[]) => {
    await apiClient.addGroupMembers(roomId, userIds);
    await syncWorkspace(roomId, false);
  };

  const handleLeaveGroup = async (roomId: string) => {
    await apiClient.leaveGroup(roomId);
    setActiveRoomId(null);
    setMobileChatOpen(false);
    await syncWorkspace(null, false);
  };

  const handleUploadFile = async (file: File): Promise<AttachmentInfo> => {
    const base64 = await readFileAsBase64(file);
    return apiClient.uploadToCatbox(file.name, file.type || 'application/octet-stream', base64);
  };

  const handleSendMessage = async (text: string, attachment: AttachmentInfo | null) => {
    if (!activeRoomId) return;
    await apiClient.sendMessage(activeRoomId, text, attachment);
    await syncWorkspace(activeRoomId, true);
  };

  const handleUpdateProfile = async (displayName: string) => {
    const res = await apiClient.updateProfile(displayName);
    setMe(res.user);
    await syncWorkspace(activeRoomId, false);
  };

  const activeRoom = rooms.find((r) => r.roomId === activeRoomId) || null;

  return (
    <>
      {!me ? (
        <AuthScreen
          onLogin={handleLogin}
          onRegister={handleRegister}
          onDemoLogin={handleDemoLogin}
          onOpenGasModal={handleOpenGasModal}
        />
      ) : (
        <div className="h-screen w-screen overflow-hidden bg-white grid grid-cols-1 md:grid-cols-[310px_1fr]">
          <div className={`${mobileChatOpen ? 'hidden md:block' : 'block'} h-full min-h-0`}>
            <Sidebar
              me={me}
              rooms={rooms}
              friendsData={friendsData}
              searchResults={searchResults}
              activeRoomId={activeRoomId}
              sidebarTab={sidebarTab}
              userQuery={userQuery}
              onChangeTab={setSidebarTab}
              onSelectRoom={handleSelectRoom}
              onUserQueryChange={setUserQuery}
              onSendFriendRequest={handleSendFriendRequest}
              onRespondRequest={handleRespondRequest}
              onStartDm={handleStartDm}
              onOpenCreateGroup={() => setCreateGroupOpen(true)}
              onOpenProfile={() => setProfileOpen(true)}
              onOpenGasModal={handleOpenGasModal}
              onLogout={handleLogout}
            />
          </div>

          <main
            className={`${
              mobileChatOpen ? 'flex' : 'hidden md:flex'
            } flex-col h-full min-h-0 min-w-0 bg-white`}
          >
            <ChatThread
              me={me}
              room={activeRoom}
              messages={messages}
              onBackMobile={() => setMobileChatOpen(false)}
              onOpenMembers={() => setMembersModalOpen(true)}
              onUploadFile={handleUploadFile}
              onSendMessage={handleSendMessage}
              onInspectReadBy={setReadByMessage}
              onOpenLightbox={setLightboxUrl}
            />
          </main>
        </div>
      )}

      <CreateGroupModal
        open={createGroupOpen}
        friends={friendsData.friends}
        onClose={() => setCreateGroupOpen(false)}
        onCreate={handleCreateGroup}
      />

      <GroupMembersModal
        room={activeRoom}
        friends={friendsData.friends}
        open={membersModalOpen}
        onClose={() => setMembersModalOpen(false)}
        onAddMembers={handleAddMembers}
        onLeaveGroup={handleLeaveGroup}
      />

      <ProfileModal
        me={me}
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSave={handleUpdateProfile}
      />

      <ReadByModal message={readByMessage} onClose={() => setReadByMessage(null)} />
      <ImageLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
      <GasExportModal
        open={gasModalOpen}
        files={kanseihinFiles}
        onClose={() => setGasModalOpen(false)}
      />
    </>
  );
}
