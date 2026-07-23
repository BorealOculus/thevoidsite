/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { theme, pageBackgroundStyle } from './theme';

interface LoginScreenProps {
  onLogin: (name: string) => Promise<string | null>;
}

export default function LoginScreen({ onLogin }: LoginScreenProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || loading) return;

    setLoading(true);
    setError('');
    const errorMessage = await onLogin(name.trim());
    if (errorMessage) setError(errorMessage);
    setLoading(false);
  };

  return (
    <div style={pageBackgroundStyle(theme.images.loginBackground)} className="min-h-screen text-zinc-300 font-sans flex items-center justify-center p-4 selection:bg-red-900/50">
      <div className="w-full max-w-md flex flex-col items-center gap-10">
        <div className="text-center space-y-4 w-full border-b border-red-900/30 pb-6 relative">
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-32 h-1 bg-red-900/40 blur-xl"></div>
          <h1 className="text-2xl md:text-4xl font-serif text-zinc-100 uppercase tracking-[0.2em] drop-shadow-[0_0_15px_rgba(153,27,27,0.5)]">
            The Abyss <br /> <span className="text-red-900 text-xl md:text-2xl">demands a name</span>
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Speak your name"
            autoFocus
            maxLength={64}
            style={{ backgroundColor: theme.colors.panelBackground }}
            className="w-full border border-zinc-700 text-zinc-200 px-6 py-4 font-mono text-sm tracking-wide text-center focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 transition-all placeholder:text-zinc-700 shadow-inner shadow-black/50 disabled:opacity-50"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="bg-red-950/50 hover:bg-red-900 text-red-200 uppercase font-serif tracking-widest px-6 py-4 border border-red-900/50 transition-colors disabled:opacity-50"
          >
            {loading ? 'Descending...' : 'Enter'}
          </button>
        </form>

        <div className="w-full min-h-[1.5rem] font-mono text-xs tracking-wide text-center">
          {error && <p className="text-red-700">{error}</p>}
        </div>
      </div>
    </div>
  );
}
