import React, { useState } from 'react';
import { validateDisplayName, validateHandle, validatePassword } from '../utils/chatLogic';

interface AuthScreenProps {
  onLogin: (handle: string, password: string) => Promise<void>;
  onRegister: (handle: string, displayName: string, password: string) => Promise<void>;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin, onRegister }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const handleErr = validateHandle(handle);
    if (handleErr) {
      setError(handleErr);
      return;
    }
    if (mode === 'register') {
      const nameErr = validateDisplayName(displayName);
      if (nameErr) {
        setError(nameErr);
        return;
      }
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setError(passErr);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin(handle.trim().toLowerCase(), password);
      } else {
        await onRegister(handle.trim().toLowerCase(), displayName.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '認証に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-[400px] border border-zinc-200 rounded-xl p-8 bg-white">
        <div className="mb-6">
          <h1 className="text-[22px] font-bold tracking-tight text-zinc-950">MonoChat</h1>
          <p className="text-[13px] text-zinc-500 mt-1">
            白とゴシック体のミニマルチャット
          </p>
        </div>

        <div
          className="grid grid-cols-2 p-1 bg-zinc-50 border border-zinc-200 rounded-lg mb-5"
          role="tablist"
          aria-label="認証モード"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-[13px] font-medium rounded-md transition-colors ${
              mode === 'login'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            ログイン
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 text-[13px] font-medium rounded-md transition-colors ${
              mode === 'register'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            新規登録
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 px-3 py-2.5 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="auth-handle" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              ユーザーID（半角英数字・_）
            </label>
            <input
              id="auth-handle"
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="example_user"
              autoComplete="username"
              required
              className="w-full px-3 py-2.5 text-sm border border-zinc-200 rounded-lg bg-white focus:outline-none focus:border-zinc-950 transition-colors"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-display-name"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                表示名
              </label>
              <input
                id="auth-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="山田 太郎"
                required
                className="w-full px-3 py-2.5 text-sm border border-zinc-200 rounded-lg bg-white focus:outline-none focus:border-zinc-950 transition-colors"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              パスワード（6文字以上）
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              className="w-full px-3 py-2.5 text-sm border border-zinc-200 rounded-lg bg-white focus:outline-none focus:border-zinc-950 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-zinc-950 hover:bg-zinc-800 text-white text-[13px] font-semibold rounded-lg transition-colors disabled:opacity-45"
          >
            {submitting ? '処理中...' : mode === 'login' ? 'ログイン' : 'アカウントを作成'}
          </button>
        </form>
      </div>
    </div>
  );
};
