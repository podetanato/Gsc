import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { ChatMessage, KanseihinFiles, PublicUser, RoomSummary } from '../types/chat';
import { formatTimeJa, getOtherReaders, validateDisplayName } from '../utils/chatLogic';

interface CreateGroupModalProps {
  open: boolean;
  friends: PublicUser[];
  onClose: () => void;
  onCreate: (name: string, memberUserIds: string[]) => Promise<void>;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  open,
  friends,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setSelectedIds([]);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = name.trim();
    if (!clean) {
      setError('グループ名を入力してください。');
      return;
    }
    if (selectedIds.length === 0) {
      setError('メンバーを1名以上選択してください。');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate(clean, selectedIds);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '作成に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/35 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-group-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 id="create-group-title" className="text-base font-bold text-zinc-950">
            グループチャットを作成
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="グループ作成モーダルを閉じる"
            className="p-1.5 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="group-name" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              グループ名
            </label>
            <input
              id="group-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              placeholder="プロジェクト連絡"
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div>
            <div className="text-xs font-semibold text-zinc-700 mb-1.5">招待する友達を選択</div>
            <div className="max-h-52 overflow-y-auto border border-zinc-200 rounded-lg divide-y divide-zinc-100">
              {friends.length === 0 ? (
                <div className="p-4 text-xs text-zinc-500 text-center">
                  先に友達タブから友達を追加してください
                </div>
              ) : (
                friends.map((f) => (
                  <label
                    key={f.userId}
                    className="flex items-center justify-between px-3 py-2.5 cursor-pointer hover:bg-zinc-50"
                  >
                    <span className="text-sm text-zinc-900">
                      {f.displayName}{' '}
                      <span className="font-mono text-xs text-zinc-400">@{f.handle}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(f.userId)}
                      onChange={() => toggleId(f.userId)}
                      className="w-4 h-4 accent-zinc-950"
                    />
                  </label>
                ))
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || friends.length === 0}
            className="w-full py-2.5 px-4 bg-zinc-950 hover:bg-zinc-800 text-white text-[13px] font-semibold rounded-lg transition-colors disabled:opacity-45"
          >
            {submitting ? '作成中...' : 'グループを作成'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface GroupMembersModalProps {
  room: RoomSummary | null;
  friends: PublicUser[];
  open: boolean;
  onClose: () => void;
  onAddMembers: (roomId: string, userIds: string[]) => Promise<void>;
  onLeaveGroup: (roomId: string) => Promise<void>;
}

export const GroupMembersModal: React.FC<GroupMembersModalProps> = ({
  room,
  friends,
  open,
  onClose,
  onAddMembers,
  onLeaveGroup,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSelectedIds([]);
  }, [open]);

  if (!open || !room) return null;

  const memberSet = new Set(room.members.map((m) => m.userId));
  const invitable = friends.filter((f) => !memberSet.has(f.userId));

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/35 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-members-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 id="group-members-title" className="text-base font-bold text-zinc-950">
            グループメンバー ({room.members.length})
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="メンバー管理モーダルを閉じる"
            className="p-1.5 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg mb-5">
          {room.members.map((m) => (
            <div key={m.userId} className="flex items-center justify-between px-3 py-2.5 text-sm">
              <span className="font-medium text-zinc-950">{m.displayName}</span>
              <span className="font-mono text-xs text-zinc-500">
                @{m.handle}
                {m.role === 'owner' ? ' · 作成者' : ''}
              </span>
            </div>
          ))}
        </div>

        <div className="mb-4">
          <div className="text-xs font-semibold text-zinc-700 mb-1.5">友達を追加招待</div>
          {invitable.length === 0 ? (
            <div className="p-3 text-xs text-zinc-500 border border-zinc-200 rounded-lg">
              追加できる友達がいません
            </div>
          ) : (
            <div className="max-h-40 overflow-y-auto border border-zinc-200 rounded-lg divide-y divide-zinc-100">
              {invitable.map((f) => (
                <label
                  key={f.userId}
                  className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-zinc-50"
                >
                  <span className="text-sm text-zinc-900">{f.displayName}</span>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(f.userId)}
                    onChange={() => toggleId(f.userId)}
                    className="w-4 h-4 accent-zinc-950"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || selectedIds.length === 0}
            onClick={async () => {
              setBusy(true);
              try {
                await onAddMembers(room.roomId, selectedIds);
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="flex-1 py-2.5 px-4 bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-45"
          >
            メンバーを追加
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onLeaveGroup(room.roomId);
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="py-2.5 px-4 border border-zinc-200 text-red-600 hover:bg-red-50 text-xs font-semibold rounded-lg transition-colors"
          >
            退出する
          </button>
        </div>
      </div>
    </div>
  );
};

interface ProfileModalProps {
  me: PublicUser | null;
  open: boolean;
  onClose: () => void;
  onSave: (displayName: string) => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ me, open, onClose, onSave }) => {
  const [name, setName] = useState(me?.displayName || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && me) {
      setName(me.displayName);
      setError(null);
    }
  }, [open, me]);

  if (!open || !me) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateDisplayName(name);
    if (err) {
      setError(err);
      return;
    }
    setSaving(true);
    try {
      await onSave(name.trim());
      onClose();
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : '更新に失敗しました。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/35 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm bg-white border border-zinc-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 id="profile-modal-title" className="text-base font-bold text-zinc-950">
            アカウント設定
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="アカウント設定を閉じる"
            className="p-1.5 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="mb-3 px-3 py-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="text-xs text-zinc-500 mb-1">ユーザーID</div>
            <div className="font-mono text-sm text-zinc-900">@{me.handle}</div>
          </div>
          <div>
            <label htmlFor="profile-name" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              表示名
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={30}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-950"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            {saving ? '保存中...' : '保存'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface ReadByModalProps {
  message: ChatMessage | null;
  onClose: () => void;
}

export const ReadByModal: React.FC<ReadByModalProps> = ({ message, onClose }) => {
  if (!message) return null;
  const readers = getOtherReaders(message);

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/35 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="readby-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xs bg-white border border-zinc-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 id="readby-modal-title" className="text-sm font-bold text-zinc-950">
            既読メンバー ({readers.length})
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="既読メンバー一覧を閉じる"
            className="p-1 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="divide-y divide-zinc-100">
          {readers.map((r) => (
            <div key={r.userId} className="flex items-center justify-between py-2 text-xs">
              <span className="font-medium text-zinc-900">{r.displayName}</span>
              <span className="tabular-nums text-zinc-500">{formatTimeJa(r.readAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface GasExportModalProps {
  open: boolean;
  files: KanseihinFiles | null;
  onClose: () => void;
}

export const GasExportModal: React.FC<GasExportModalProps> = ({ open, files, onClose }) => {
  const [tab, setTab] = useState<'gs' | 'html' | 'readme'>('gs');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const activeContent = files
    ? tab === 'gs'
      ? files.codeGs
      : tab === 'html'
        ? files.indexHtml
        : files.readmeMd
    : '';
  const activeFilename = tab === 'gs' ? 'Code.gs' : tab === 'html' ? 'Index.html' : 'README.md';

  const handleCopy = async () => {
    if (!activeContent) return;
    await navigator.clipboard.writeText(activeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!activeContent) return;
    const blob = new Blob([activeContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gas-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-white border border-zinc-200 rounded-xl p-6 flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h3 id="gas-modal-title" className="text-base font-bold text-zinc-950">
              完成品コード（kanseihinフォルダ）
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Google Apps Scriptとスプレッドシートへそのまま貼り付けて使える完成コードです
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="GASコードモーダルを閉じる"
            className="p-1.5 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="inline-flex p-1 bg-zinc-100 rounded-lg gap-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'gs'}
              onClick={() => setTab('gs')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === 'gs' ? 'bg-white text-zinc-950 shadow-2xs' : 'text-zinc-600'
              }`}
            >
              Code.gs
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'html'}
              onClick={() => setTab('html')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === 'html' ? 'bg-white text-zinc-950 shadow-2xs' : 'text-zinc-600'
              }`}
            >
              Index.html
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'readme'}
              onClick={() => setTab('readme')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === 'readme' ? 'bg-white text-zinc-950 shadow-2xs' : 'text-zinc-600'
              }`}
            >
              導入手順
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg hover:bg-zinc-50"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'コピーしました' : 'コピー'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-950 text-white rounded-lg hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ダウンロード</span>
            </button>
          </div>
        </div>

        <pre className="flex-1 overflow-auto p-4 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-mono text-zinc-900 leading-relaxed whitespace-pre">
          {files ? activeContent : '読み込み中...'}
        </pre>
      </div>
    </div>
  );
};

interface ImageLightboxProps {
  url: string | null;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ url, onClose }) => {
  if (!url) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="拡大画像"
      onClick={onClose}
    >
      <div className="relative max-w-[92vw] max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label="拡大画像を閉じる"
          className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-zinc-950 border border-zinc-200 flex items-center justify-center shadow"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
        <img
          src={url}
          alt="添付画像プレビュー"
          referrerPolicy="no-referrer"
          className="max-w-[90vw] max-h-[86vh] rounded-lg bg-white object-contain"
        />
      </div>
    </div>
  );
};
