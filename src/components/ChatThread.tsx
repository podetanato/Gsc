import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, FileText, Paperclip, Send, Users, X } from 'lucide-react';
import type { AttachmentInfo, ChatMessage, PublicUser, RoomSummary } from '../types/chat';
import {
  formatFileSize,
  formatReadReceiptLabel,
  formatTimeJa,
  getOtherReaders,
  isImageMime,
  isSafeAttachmentUrl,
  MAX_UPLOAD_BYTES,
} from '../utils/chatLogic';

interface ChatThreadProps {
  me: PublicUser;
  room: RoomSummary | null;
  messages: ChatMessage[];
  onBackMobile: () => void;
  onOpenMembers: () => void;
  onUploadFile: (file: File) => Promise<AttachmentInfo>;
  onSendMessage: (text: string, attachment: AttachmentInfo | null) => Promise<void>;
  onInspectReadBy: (message: ChatMessage) => void;
  onOpenLightbox: (url: string) => void;
}

export const ChatThread: React.FC<ChatThreadProps> = ({
  me,
  room,
  messages,
  onBackMobile,
  onOpenMembers,
  onUploadFile,
  onSendMessage,
  onInspectReadBy,
  onOpenLightbox,
}) => {
  const [text, setText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<AttachmentInfo | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const prevRoomIdRef = useRef<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isRoomSwitch = prevRoomIdRef.current !== (room?.roomId || null);
    prevRoomIdRef.current = room?.roomId || null;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (isRoomSwitch || nearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [room?.roomId, messages.length]);

  if (!room) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
        <div className="text-[15px] font-semibold text-zinc-950 mb-1.5">
          トークを選択してください
        </div>
        <p className="text-[13px] text-zinc-500 max-w-sm">
          左側のリストからDMまたはグループチャットを開くか、友達タブから新しいトークを始められます。
        </p>
      </div>
    );
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('ファイルサイズは25MB以下にしてください。');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const uploaded = await onUploadFile(file);
      setPendingAttachment(uploaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ファイルアップロードに失敗しました。');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (uploading || sending) return;
    const clean = text.trim();
    if (!clean && !pendingAttachment) return;

    setError(null);
    setSending(true);
    try {
      await onSendMessage(clean, pendingAttachment);
      setText('');
      setPendingAttachment(null);
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'メッセージの送信に失敗しました。');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white">
      <header className="px-4 md:px-6 py-3.5 border-b border-zinc-200 flex items-center justify-between gap-4 min-h-[61px]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="トーク一覧に戻る"
            className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>戻る</span>
          </button>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-zinc-950 truncate">{room.name}</h2>
            <div className="text-xs text-zinc-500 tabular-nums">
              {room.type === 'group'
                ? `グループ · ${room.members.length}人のメンバー`
                : 'ダイレクトメッセージ'}
            </div>
          </div>
        </div>

        {room.type === 'group' && (
          <button
            type="button"
            onClick={onOpenMembers}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-900 border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>メンバー管理</span>
          </button>
        )}
      </header>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 md:px-6 py-6 flex flex-col gap-4"
        data-testid="messages-list"
      >
        {messages.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-xs text-zinc-500">
            まだメッセージがありません。最初のメッセージを送信しましょう。
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === me.userId;
            const readLabel = formatReadReceiptLabel(msg, me.userId, room.type);
            const otherReaders = getOtherReaders(msg);
            const safeAttachmentUrl =
              msg.attachment && isSafeAttachmentUrl(msg.attachment.url)
                ? msg.attachment.url
                : null;

            return (
              <div
                key={msg.messageId}
                className={`flex flex-col max-w-[82%] md:max-w-[70%] ${
                  isMine ? 'self-end items-end' : 'self-start items-start'
                }`}
              >
                {!isMine && (
                  <div className="text-[11px] text-zinc-500 mb-1 px-0.5">{msg.senderName}</div>
                )}

                <div
                  className={`px-3.5 py-2.5 rounded-xl text-sm leading-relaxed break-words whitespace-pre-wrap ${
                    isMine
                      ? 'bg-zinc-950 text-white rounded-br-sm'
                      : 'bg-zinc-50 text-zinc-950 border border-zinc-200 rounded-bl-sm'
                  }`}
                >
                  {msg.text && <div>{msg.text}</div>}

                  {msg.attachment && safeAttachmentUrl && (
                    <div className={msg.text ? 'mt-2' : ''}>
                      {isImageMime(msg.attachment.mime) ? (
                        <button
                          type="button"
                          onClick={() => onOpenLightbox(safeAttachmentUrl)}
                          aria-label={`${msg.attachment.name}を拡大表示`}
                          className="block text-left"
                        >
                          <img
                            src={safeAttachmentUrl}
                            alt={msg.attachment.name}
                            referrerPolicy="no-referrer"
                            className="max-w-[280px] max-h-[240px] rounded-lg border border-zinc-200/40 object-cover bg-white"
                          />
                        </button>
                      ) : (
                        <a
                          href={safeAttachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                            isMine
                              ? 'border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800'
                              : 'border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-100'
                          }`}
                        >
                          <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="truncate max-w-[180px] font-medium">
                            {msg.attachment.name}
                          </span>
                          <span className="tabular-nums opacity-70 shrink-0">
                            · {formatFileSize(msg.attachment.size)}
                          </span>
                          <Download className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums px-0.5">
                  {readLabel &&
                    (room.type === 'group' ? (
                      <button
                        type="button"
                        onClick={() => onInspectReadBy(msg)}
                        className="font-medium text-zinc-700 underline underline-offset-2 hover:text-zinc-950"
                      >
                        {readLabel}
                      </button>
                    ) : (
                      <span
                        title={`既読時刻: ${formatTimeJa(otherReaders[0]?.readAt || '')}`}
                        className="font-medium text-zinc-700"
                      >
                        {readLabel}
                      </span>
                    ))}
                  <span>{formatTimeJa(msg.createdAt)}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSubmit} className="px-4 md:px-6 py-3.5 border-t border-zinc-200 bg-white">
        {pendingAttachment && (
          <div className="mb-2.5 px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-zinc-600 shrink-0" aria-hidden="true" />
              <span className="font-medium text-zinc-900 truncate">{pendingAttachment.name}</span>
              <span className="text-zinc-500 tabular-nums shrink-0">
                · {formatFileSize(pendingAttachment.size)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingAttachment(null)}
              aria-label="添付ファイルを取り消す"
              className="p-1 text-zinc-500 hover:text-zinc-950 rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-2.5 px-3 py-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg"
          >
            {error}
          </div>
        )}

        <div className="flex items-end gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Catboxへアップロードするファイルを選択"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="h-[42px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-800 border border-zinc-200 rounded-lg bg-white hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uploading ? '送信中...' : '添付'}</span>
          </button>

          <label htmlFor="chat-composer" className="sr-only">
            メッセージ入力
          </label>
          <textarea
            id="chat-composer"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="メッセージを入力"
            className="flex-1 min-h-[42px] max-h-[120px] px-3 py-2.5 text-sm border border-zinc-200 rounded-lg resize-none focus:outline-none focus:border-zinc-950 transition-colors"
          />

          <button
            type="submit"
            disabled={uploading || sending || (!text.trim() && !pendingAttachment)}
            className="h-[42px] px-4 inline-flex items-center gap-1.5 bg-zinc-950 hover:bg-zinc-800 text-white text-[13px] font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>送信</span>
          </button>
        </div>
      </form>
    </div>
  );
};
