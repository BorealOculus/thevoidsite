/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import LoginScreen from './LoginScreen';
import { theme, pageBackgroundStyle } from './theme';

const USERNAME_STORAGE_KEY = 'voidsite_username';

function FrameImages({ image }: { image: string }) {
  return (
    <>
      <img
        src={image}
        alt="Canvas"
        className="absolute top-[11.7%] left-[14.5%] w-[70.7%] h-[76.3%] object-cover opacity-60"
      />
      <img
        src={theme.images.frame}
        alt="Frame"
        className="absolute inset-0 w-full h-full object-contain drop-shadow-2xl"
      />
    </>
  );
}

function Portrait({ image, rotated }: { image: string; rotated?: boolean }) {
  // Rotated frames use a plain (untransformed) landscape box for layout, with the
  // rotation applied only to an absolutely-positioned inner element. This keeps the
  // rotate transform out of the layout flow, so the painted frame can never drift
  // sideways from its layout box (the bug that plagued the transform-on-flow-box version).
  if (rotated) {
    return (
      <div className="w-full max-w-xs mx-auto aspect-[376/297] relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3/4 aspect-[297/376] rotate-90">
          <FrameImages image={image} />
        </div>
      </div>
    );
  }
  return (
    <div className="w-full max-w-xs mx-auto aspect-[297/376] relative">
      <FrameImages image={image} />
    </div>
  );
}

export default function App() {
  const [username, setUsername] = useState<string | null>(() => localStorage.getItem(USERNAME_STORAGE_KEY));
  const [realName, setRealName] = useState<string | null>(null);
  const [showLogoutMenu, setShowLogoutMenu] = useState(false);
  const logoutMenuRef = useRef<HTMLDivElement>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const [isMuted, setIsMuted] = useState(false);

  const toggleMute = () => {
    setIsMuted(v => !v);
    // A click is a user gesture, so this reliably starts playback even if an
    // earlier autoplay attempt (e.g. on page load) was silently blocked.
    audioRef.current?.play().catch(() => {});
  };

  const [query, setQuery] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [remainingTries, setRemainingTries] = useState<number | null>(null);

  useEffect(() => {
    if (!username) return;

    fetch(`/api/counter?username=${encodeURIComponent(username)}`)
      .then(res => {
        if (!res.ok) throw new Error('Unknown user');
        return res.json();
      })
      .then(data => {
        if (typeof data.questionsleft === 'number') {
          setRemainingTries(data.questionsleft);
        }
        if (typeof data.realname === 'string') {
          setRealName(data.realname);
        }
      })
      .catch(() => {
        // The stored name is no longer recognized by the archives; log out.
        localStorage.removeItem(USERNAME_STORAGE_KEY);
        setUsername(null);
      });
  }, [username]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = theme.audio.volume;
    }
    // Best-effort: works if the browser allows it (e.g. this load followed a
    // real navigation gesture); silently does nothing if blocked.
    audioRef.current?.play().catch(() => {});
  }, []);

  useEffect(() => {
    // Fallback for when the above autoplay attempt is blocked (the common
    // case: a returning visit lands straight on the main page with no click
    // yet). Any click or keypress anywhere is a real user gesture, so use
    // the first one to start playback automatically rather than requiring
    // the visitor to specifically find the mute toggle.
    const tryPlay = () => {
      audioRef.current?.play().catch(() => {});
      document.removeEventListener('pointerdown', tryPlay);
      document.removeEventListener('keydown', tryPlay);
    };
    document.addEventListener('pointerdown', tryPlay);
    document.addEventListener('keydown', tryPlay);
    return () => {
      document.removeEventListener('pointerdown', tryPlay);
      document.removeEventListener('keydown', tryPlay);
    };
  }, []);

  useEffect(() => {
    if (!showLogoutMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (logoutMenuRef.current && !logoutMenuRef.current.contains(e.target as Node)) {
        setShowLogoutMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showLogoutMenu]);

  const handleLogin = async (name: string): Promise<string | null> => {
    // Called synchronously within the click that triggered this function, so
    // the browser still recognizes it as gesture-initiated. Calling this
    // *after* the awaited fetch below risks the gesture allowance expiring
    // during the network round-trip, which silently blocks playback.
    audioRef.current?.play().catch(() => {});
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name }),
      });
      const data = await response.json();

      if (!response.ok) {
        return data.error || 'The archives do not recognize that name.';
      }

      localStorage.setItem(USERNAME_STORAGE_KEY, data.username);
      setUsername(data.username);
      if (typeof data.realname === 'string') {
        setRealName(data.realname);
      }
      if (typeof data.questionsleft === 'number') {
        setRemainingTries(data.questionsleft);
      }
      return null;
    } catch {
      return 'Failed to reach the dark archives. Check your connection.';
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(USERNAME_STORAGE_KEY);
    setUsername(null);
    setRealName(null);
    setQuery('');
    setOutput('');
    setRemainingTries(null);
    setShowLogoutMenu(false);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !username) return;

    if (remainingTries !== null && remainingTries <= 0) {
      setOutput('Your essence is depleted. No more questions allowed.');
      return;
    }

    setLoading(true);
    setOutput('Consulting the archives...');

    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, username }),
      });

      const data = await response.json();
      
      if (response.status === 403) {
        setOutput(data.error || 'Your essence is depleted. No more questions allowed.');
        if (typeof data.questionsleft === 'number') setRemainingTries(data.questionsleft);
        return;
      }

      if (data.answer) {
        setOutput(data.answer);
        if (typeof data.questionsleft === 'number') {
          setRemainingTries(data.questionsleft);
        }
      } else {
        setOutput('The connection to the abyss was severed.');
      }
    } catch (error) {
      setOutput('Failed to reach the dark archives. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const audioAndMuteControl = (
    <>
      <audio ref={audioRef} src={theme.audio.music} loop muted={isMuted} />
      {/* Invisible hover zone; the button only fades in once the cursor is over it */}
      <div className="fixed bottom-4 left-4 z-50 group">
        <button
          onClick={toggleMute}
          className="opacity-40 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-300 font-mono text-xs uppercase tracking-widest text-zinc-400 hover:text-red-200"
        >
          {isMuted ? 'Hums of the Void' : 'Silence'}
        </button>
      </div>
    </>
  );

  if (!username) {
    return (
      <>
        {audioAndMuteControl}
        <LoginScreen onLogin={handleLogin} />
      </>
    );
  }

  return (
    <div style={pageBackgroundStyle(theme.images.mainBackground)} className="min-h-screen text-zinc-300 font-sans px-4 pt-20 pb-4 md:p-8 flex flex-col items-center justify-center selection:bg-red-900/50 overflow-x-hidden">
      {audioAndMuteControl}
      {/* Mentioned name (click to disavow it) */}
      <div ref={logoutMenuRef} className="fixed top-4 left-1/2 -translate-x-1/2 z-50 text-center">
        <button
          onClick={() => setShowLogoutMenu(v => !v)}
          className="font-mono text-xs uppercase tracking-widest text-zinc-400 hover:text-red-200 underline underline-offset-4 decoration-zinc-600 hover:decoration-red-900/60 transition-colors"
        >
          {realName ?? username}
        </button>
        {showLogoutMenu && (
          <div className="mt-2">
            <button
              onClick={handleLogout}
              className="font-mono text-xs uppercase tracking-widest text-zinc-500 hover:text-red-300 transition-colors"
            >
              This Name Isn't Mine
            </button>
          </div>
        )}
      </div>

      <div className="w-full max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">

        {/* Left Column (PNG placeholder) */}
        <div className="hidden md:flex flex-col items-center justify-center w-full aspect-[297/376] relative group overflow-visible self-center scale-110 -translate-y-12">
          {/* Canvas Image */}
          <img
            src={theme.images.canvasImageLeft}
            alt="Canvas"
            className="absolute top-[11.7%] left-[14.5%] w-[70.7%] h-[76.3%] object-cover opacity-60 group-hover:opacity-80 transition-opacity duration-700 z-0"
          />
          {/* Frame overlay */}
          <img
            src={theme.images.frame}
            alt="Frame"
            className="absolute inset-0 w-full h-full object-contain z-10 drop-shadow-2xl"
          />
        </div>

        {/* Center Column */}
        <div className="md:col-span-2 flex flex-col items-center gap-6">

          <div className="text-center space-y-4 w-full border-b border-red-900/30 pb-6 relative">
            <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-32 h-1 bg-red-900/40 blur-xl"></div>
            <h1 className="text-3xl md:text-5xl font-serif text-zinc-100 uppercase tracking-[0.2em] drop-shadow-[0_0_15px_rgba(153,27,27,0.5)]">
              The Abyss <br/> <span className="text-red-900 text-2xl md:text-3xl">shall answer</span>
            </h1>
          </div>

          <form onSubmit={handleSearch} className="w-full max-w-lg flex flex-col gap-4 relative z-10">
            <div className="flex items-center gap-4 w-full">
              <div className="text-zinc-500 font-serif text-sm tracking-widest whitespace-nowrap">
                Questions: {remainingTries ?? '...'}
              </div>
              <div className="relative flex-1">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ask Away"
                  style={{ backgroundColor: theme.colors.panelBackground }}
                  className="w-full border border-zinc-700 text-zinc-200 px-6 py-4 font-mono text-sm tracking-wide focus:outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800 transition-all placeholder:text-zinc-700 shadow-inner shadow-black/50"
                  disabled={loading || (remainingTries !== null && remainingTries <= 0)}
                />
                <div className="absolute right-0 top-0 bottom-0 flex items-center pr-2">
                  <button
                    type="submit"
                    disabled={loading || (remainingTries !== null && remainingTries <= 0)}
                    className="bg-red-950/50 hover:bg-red-900 text-red-200 uppercase font-serif tracking-widest px-6 py-2 border border-red-900/50 transition-colors disabled:opacity-50"
                  >
                    {loading ? '...' : 'Ask'}
                  </button>
                </div>
              </div>
            </div>
          </form>

          <div style={{ backgroundColor: theme.colors.panelBackground }} className="w-full h-48 border border-zinc-800 p-6 font-mono text-sm tracking-wide leading-relaxed overflow-y-auto relative shadow-inner shadow-black/80">
             <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-900/20 to-transparent"></div>
             {output ? (
               <p className="text-zinc-400 whitespace-pre-wrap">{output}</p>
             ) : (
               <p className="text-zinc-700 italic">[ The Abyss Shall Answer... ]</p>
             )}
          </div>

          {/* Bottom Column (PNG placeholder, desktop only — mobile shows it in the stacked portrait list below).
              Landscape layout box is untransformed; rotation is on the absolutely-positioned inner element. */}
          <div className="hidden md:block w-full max-w-[380px] aspect-[376/297] relative mx-auto">
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3/4 aspect-[297/376] rotate-90">
               {/* Canvas Image */}
               <img
                 src={theme.images.canvasImageBottom}
                 alt="Canvas"
                 className="absolute top-[11.7%] left-[14.5%] w-[70.7%] h-[76.3%] object-cover opacity-60 z-0"
               />
               {/* Frame overlay */}
               <img
                 src={theme.images.frame}
                 alt="Frame"
                 className="absolute inset-0 w-full h-full object-contain z-10 drop-shadow-2xl"
               />
             </div>
          </div>

        </div>

        {/* Right Column (PNG placeholder) */}
        <div className="hidden md:flex flex-col items-center justify-center w-full aspect-[297/376] relative group overflow-visible self-center -scale-x-110 scale-y-110 -translate-y-12">
          {/* Canvas Image */}
          <img
            src={theme.images.canvasImageRight}
            alt="Canvas"
            className="absolute top-[11.7%] left-[14.5%] w-[70.7%] h-[76.3%] object-cover opacity-60 group-hover:opacity-80 transition-opacity duration-700 z-0"
          />
          {/* Frame overlay */}
          <img
            src={theme.images.frame}
            alt="Frame"
            className="absolute inset-0 w-full h-full object-contain z-10 drop-shadow-2xl"
          />
        </div>

      </div>

      {/* Mobile Portrait Stack (left, bottom, right — scrolls with the page) */}
      <div className="md:hidden w-full flex flex-col items-center gap-8 mt-10">
        <Portrait image={theme.images.canvasImageLeft} />
        <Portrait image={theme.images.canvasImageBottom} rotated />
        <Portrait image={theme.images.canvasImageRight} />
      </div>
    </div>
  );
}
