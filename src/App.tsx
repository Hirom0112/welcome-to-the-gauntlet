import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { bootGame } from './game.js';
import { clearNetSession } from './net/session.js';

// Lazy-load the heavy intro + select UI.
// IntroVideo plays the rendered MP4 if present, else falls back to R3F.
const IntroVideo = lazy(() => import('./intro/IntroVideo'));
const CharacterSelect = lazy(() => import('./select/CharacterSelect'));
const PlayAgain = lazy(() => import('./select/PlayAgain'));

// Dev shortcuts: #select jumps to character-select; #game/#fight/#win boot the game.
const hash = window.location.hash.replace('#', '');
const startInSelect = hash === 'select';
const startInGame = ['game', 'fight', 'win', 'botfight'].includes(hash);

type Phase = 'intro' | 'select' | 'game';
type Picks = { p1: string; p2: string; cpu?: boolean; cpuP1?: boolean; online?: boolean; seat?: string } | null;

export default function App() {
  const [phase, setPhase] = useState<Phase>(startInGame ? 'game' : startInSelect ? 'select' : 'intro');
  const [picks, setPicks] = useState<Picks>(null);
  const [matchOver, setMatchOver] = useState(false);
  const [muted, setMuted] = useState(false);
  const booted = useRef(false);
  const gameRef = useRef<any>(null);
  const musicRef = useRef<HTMLAudioElement>(null);

  // cinematic → character select
  const handleIntroDone = useCallback(() => setPhase('select'), []);

  // character select → boot the fight with the chosen fighters
  const handleConfirm = useCallback((p: NonNullable<Picks>) => {
    setPicks(p);
    setMatchOver(false);
    setPhase('game');
  }, []);

  // Tear the Phaser game down so the next match boots fresh.
  const teardown = useCallback(() => {
    gameRef.current?.destroy(true);
    gameRef.current = null;
    booted.current = false;
    setMatchOver(false);
    clearNetSession(); // drop any online room so the next match reconnects fresh
  }, []);

  const playAgain = useCallback(() => { teardown(); setPhase('select'); }, [teardown]);
  const quit = useCallback(() => { teardown(); setPhase('intro'); }, [teardown]);

  useEffect(() => {
    if (phase === 'game' && !booted.current) {
      booted.current = true;
      const game = bootGame('game', picks || {});
      gameRef.current = game;
      // Phaser win scene signals when the match is over → show Play Again.
      game.events.on('gauntlet:matchover', () => setMatchOver(true));
    }
  }, [phase, picks]);

  // One persistent music bed: starts at character-select and keeps playing
  // through the fight and back again (only paused during the cinematic intro,
  // which has its own audio).
  useEffect(() => {
    const a = musicRef.current;
    if (!a) return;
    // Duck the bed hard during the fight so combat SFX + the announcer are
    // clearly audible; keep it fuller in the menus.
    a.volume = phase === 'game' ? 0.14 : 0.34;
    if (phase === 'intro') {
      a.pause();
    } else {
      a.play().catch(() => {});
    }
  }, [phase]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000' }}>
      {phase === 'game' && (
        <div id="game" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      )}

      <Suspense fallback={<BlackScreen />}>
        {phase === 'intro' && <IntroVideo onComplete={handleIntroDone} />}
        {phase === 'select' && <CharacterSelect onConfirm={handleConfirm} />}
        {phase === 'game' && matchOver && <PlayAgain onYes={playAgain} onNo={quit} />}
      </Suspense>

      {/* Persistent, looping music bed across select → fight → select. */}
      <audio ref={musicRef} src="/assets/audio/menu_loop.mp3" loop muted={muted} />
      {phase !== 'intro' && (
        <button
          onClick={() => { const a = musicRef.current; if (a) { a.muted = !a.muted; setMuted(a.muted); a.play().catch(() => {}); } }}
          style={{ position: 'fixed', right: 16, top: 16, zIndex: 60, background: 'none', border: 'none', color: '#fff', fontSize: 22, opacity: 0.6, cursor: 'pointer' }}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      )}
    </div>
  );
}

function BlackScreen() {
  return <div style={{ position: 'fixed', inset: 0, background: '#000' }} />;
}
