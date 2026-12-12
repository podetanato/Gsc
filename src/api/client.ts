import type {
  AttachmentInfo,
  KanseihinFiles,
  PublicUser,
  UserSearchResult,
  WorkspacePayload,
} from '../types/chat';

export class ApiClient {
  private token: string | null = null;

  setToken(token: string | null) {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(url: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `通信エラー (${res.status})`);
    }
    return data as T;
  }

  async register(handle: string, displayName: string, password: string) {
    return this.request<{ token: string; user: PublicUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ handle, displayName, password }),
    });
  }

  async login(handle: string, password: string) {
    return this.request<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ handle, password }),
    });
  }

  async demoLogin(handle: 'sakura' | 'kenji' | 'aoi') {
    return this.request<{ token: string; user: PublicUser }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ handle }),
    });
  }

  async logout() {
    if (!this.token) return;
    await this.request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).catch(() => {});
    this.token = null;
  }

  async updateProfile(displayName: string) {
    return this.request<{ user: PublicUser }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    });
  }

  async syncWorkspace(activeRoomId: string | null, markRead: boolean) {
    const params = new URLSearchParams();
    if (activeRoomId) params.set('activeRoomId', activeRoomId);
    if (markRead) params.set('markRead', '1');
    return this.request<WorkspacePayload>(`/api/workspace?${params.toString()}`);
  }

  async searchUsers(query: string) {
    const params = new URLSearchParams({ q: query });
    const res = await this.request<{ users: UserSearchResult[] }>(`/api/users/search?${params.toString()}`);
    return res.users;
  }

  async sendFriendRequest(targetUserId: string) {
    return this.request<{ status: string; id: string }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  }

  async respondFriendRequest(requestId: string, accept: boolean) {
    return this.request<{ ok: boolean; status: string }>('/api/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ requestId, accept }),
    });
  }

  async openOrCreateDm(friendUserId: string) {
    return this.request<{ roomId: string }>('/api/rooms/dm', {
      method: 'POST',
      body: JSON.stringify({ friendUserId }),
    });
  }

  async createGroup(name: string, memberUserIds: string[]) {
    return this.request<{ roomId: string }>('/api/rooms/group', {
      method: 'POST',
      body: JSON.stringify({ name, memberUserIds }),
    });
  }

  async addGroupMembers(roomId: string, userIds: string[]) {
    return this.request<{ ok: boolean }>(`/api/rooms/${encodeURIComponent(roomId)}/members`, {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    });
  }

  async leaveGroup(roomId: string) {
    return this.request<{ ok: boolean }>(`/api/rooms/${encodeURIComponent(roomId)}/leave`, {
      method: 'POST',
    });
  }

  async uploadToCatbox(fileName: string, mimeType: string, dataBase64: string) {
    return this.request<AttachmentInfo>('/api/upload', {
      method: 'POST',
      body: JSON.stringify({ fileName, mimeType, dataBase64 }),
    });
  }

  async sendMessage(roomId: string, text: string, attachment: AttachmentInfo | null) {
    return this.request<{ ok: boolean; messageId: string }>('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ roomId, text, attachment }),
    });
  }

  async fetchKanseihinFiles() {
    return this.request<KanseihinFiles>('/api/kanseihin');
  }
}

export const apiClient = new ApiClient();
