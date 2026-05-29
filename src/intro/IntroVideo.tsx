import { Suspense, lazy, useEffect, useRef, useState } from 'react';

// Hybrid intro: plays the pre-rendered Blender cinematic (/intro/intro.mp4) if
// it exists, otherwise falls back to the live R3F IntroScene. Drop the MP4 in
// and it auto-takes-over — no code change needed.
const IntroScene = lazy(() => import('../../components/IntroScene'));

type Props = { onComplete?: () => void };
type Mode = 'checking' | 'video' | 'r3f';

const Black = () => <div style={{ position: 'fixed', inset: 0, background: '#000' }} />;

export default function IntroVideo({ onComplete }: Props) {
  const [mode, setMode] = useState<Mode>('checking');
  const [muted, setMuted] = useState(false);
  const [started, setStarted] = useState(false); // gate: play with sound on first click
  const [hover, setHover] = useState(false);
  const [ended, setEnded] = useState(false);
  const [showTitle, setShowTitle] = useState(false); // breathing GAUNTLET title over the frozen standoff
  const [showLogo, setShowLogo] = useState(false); // BLACKMARK STUDIO badge over the rocket opening
  const [nagged, setNagged] = useState(0); // how many times they've clicked NO on the ready popup
  const videoRef = useRef<HTMLVideoElement>(null);
  const thudRef = useRef<HTMLAudioElement>(null);
  const bedRef = useRef<HTMLAudioElement>(null); // looping epic bed under the held standoff

  // Fade a looping music bed in so the cinematic doesn't fall silent when the
  // short video ends — it keeps building under the "press any key" standoff.
  const startBed = () => {
    const b = bedRef.current;
    if (!b) return;
    b.muted = muted;
    b.volume = 0;
    b.play().catch(() => {});
    let v = 0;
    const id = window.setInterval(() => {
      v = Math.min(0.5, v + 0.035);
      b.volume = v;
      if (v >= 0.5) window.clearInterval(id);
    }, 80);
  };

  // stop the bed when leaving the intro
  useEffect(() => () => { const b = bedRef.current; if (b) b.pause(); }, []);

  // Short UI "thud" on hover / click — like a game menu. Audio is blocked until
  // the first gesture, so the very first hover may be silent; fine after that.
  const thud = () => { const a = thudRef.current; if (a) { a.currentTime = 0; a.play().catch(() => {}); } };

  // Once the cinematic ends, hold on the last frame and wait for a click/key.
  useEffect(() => {
    if (!ended) return;
    const go = () => onComplete?.();
    window.addEventListener('keydown', go);
    window.addEventListener('pointerdown', go);
    return () => {
      window.removeEventListener('keydown', go);
      window.removeEventListener('pointerdown', go);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);

  // detect whether the rendered MP4 is present
  useEffect(() => {
    let alive = true;
    // Note: dev servers serve index.html (200, text/html) for missing files,
    // so check the content-type — only a real MP4 reports a video/* type.
    fetch('/intro/intro.mp4', { method: 'HEAD' })
      .then((r) => {
        const ct = r.headers.get('content-type') || '';
        if (alive) setMode(r.ok && ct.includes('video') ? 'video' : 'r3f');
      })
      .catch(() => { if (alive) setMode('r3f'); });
    return () => { alive = false; };
  }, []);

  // Begin the cinematic WITH sound (called from the user's first click — the
  // gesture browsers require to allow audio playback).
  const begin = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    setMuted(false);
    v.currentTime = 0;
    v.play().catch(() => {
      // last-ditch: if audio is somehow still blocked, play muted so the
      // visuals never stall.
      v.muted = true; setMuted(true); v.play().catch(() => {});
    });
    setStarted(true);
    setShowLogo(true); // badge shows over the opening, fades as the rocket launches
  };

  if (mode === 'checking') return <Black />;
  if (mode === 'r3f')
    return (
      <Suspense fallback={<Black />}>
        <IntroScene onComplete={onComplete} />
      </Suspense>
    );

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000' }}>
      <video
        ref={videoRef}
        src="/intro/intro.mp4"
        muted={muted}
        playsInline
        preload="auto"
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          if (t >= 9.4) setShowTitle(true);
          if (t >= 2.6) setShowLogo(false); // unmount badge after the rocket has launched
        }}
        onEnded={() => { setEnded(true); setShowTitle(true); startBed(); }}
        onError={() => setMode('r3f')}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      />

      {/* Title-card animations. */}
      <style>{`
        @keyframes gauntletIn { from { opacity:0; transform:translateY(28px) scale(.94); } to { opacity:1; transform:none; } }
        @keyframes logoFlash { 0%{opacity:0;transform:scale(.96);} 16%{opacity:1;transform:scale(1);} 66%{opacity:1;transform:scale(1);} 100%{opacity:0;transform:scale(1.03);} }
        @keyframes bannerBreath {
          0%,100% { transform:scale(1);    filter:drop-shadow(0 6px 14px rgba(0,0,0,.6)) drop-shadow(0 0 14px rgba(255,90,30,.35)); }
          50%     { transform:scale(1.045); filter:drop-shadow(0 6px 14px rgba(0,0,0,.6)) drop-shadow(0 0 30px rgba(255,120,40,.75)); }
        }
        @keyframes keyPulse { 0%,100% { opacity:.45; } 50% { opacity:.9; } }
        @keyframes popIn { from { opacity:0; transform:scale(.86); } to { opacity:1; transform:scale(1); } }
        @keyframes nagShake { 0%,100%{transform:translateX(0);} 20%{transform:translateX(-7px);} 40%{transform:translateX(7px);} 60%{transform:translateX(-5px);} 80%{transform:translateX(5px);} }

        /* Ready-popup buttons: scale + glow on hover, press-in on active. */
        .gx-choice { background:none; border:0; padding:0; cursor:pointer; pointer-events:auto; transition:transform 140ms ease, filter 140ms ease; }
        .gx-choice img { display:block; width:100%; height:auto; }
        .gx-choice:hover { transform:scale(1.09); filter:drop-shadow(0 0 16px rgba(255,150,40,.85)) brightness(1.12); }
        .gx-choice:active { transform:scale(0.97); filter:drop-shadow(0 0 10px rgba(255,120,30,.7)); }
      `}</style>

      {/* BLACKMARK STUDIO wordmark, seated on the lower band of the grey emblem
          in the opening — fades out as the rocket launches (~1.6–2s). */}
      {started && showLogo && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 6, pointerEvents: 'none',
          animation: 'logoFlash 1.9s ease-in-out both',
        }}>
          <img
            src="/intro/blackmark.png"
            alt="Blackmark Studio"
            style={{
              position: 'absolute', top: '77%', left: '50%', transform: 'translate(-50%, -50%)',
              width: 'min(27vw, 340px)', objectFit: 'contain',
              filter: 'drop-shadow(0 3px 10px rgba(0,0,0,.55))',
            }}
          />
        </div>
      )}

      {/* WELCOME TO THE GAUNTLET title + breathing FIGHT banner — fade in as the
          fighters freeze. */}
      {started && showTitle && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 6, pointerEvents: 'none',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between',
          padding: '4vh 0 3vh', textAlign: 'center',
        }}>
          <img
            src="/intro/title.png"
            alt="Welcome to the Gauntlet"
            style={{ width: 'min(50vw, 640px)', maxHeight: '34vh', objectFit: 'contain', animation: 'gauntletIn 900ms cubic-bezier(.2,.8,.2,1) both', filter: 'drop-shadow(0 6px 18px rgba(0,0,0,.7))' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.4vh' }}>
            {/* scaleX wrapper stretches the banner wider; img keeps the breathing scale */}
            <div style={{ transform: 'scaleX(1.12)' }}>
              <img
                src="/intro/fight-banner.png"
                alt="Fight"
                style={{ width: 'min(80vw, 1120px)', maxHeight: '24vh', objectFit: 'contain', animation: 'bannerBreath 2.2s ease-in-out infinite' }}
              />
            </div>
            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: 'clamp(11px,1.2vw,15px)', letterSpacing: '0.35em', textIndent: '0.35em', color: '#fff', animation: 'keyPulse 1.8s ease-in-out infinite', textShadow: '0 2px 8px rgba(0,0,0,.9)' }}>
              PRESS ANY KEY
            </div>
          </div>
        </div>
      )}

      {/* Hover/click thud SFX. */}
      <audio ref={thudRef} src="/intro/thud.mp3" preload="auto" />
      {/* Looping epic bed — fades in when the video ends so the standoff keeps building. */}
      <audio ref={bedRef} src="/assets/audio/fight_theme.mp3" loop preload="auto" />

      {/* "Are you ready for The Gauntlet?" popup — first click unlocks audio and
          plays with full sound. NO re-asks with a cheeky line. */}
      {!started && (
        <div
          style={{
            position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: '2.4vh',
            background: 'radial-gradient(circle at center, rgba(0,0,0,0.45), rgba(0,0,0,0.88))',
            zIndex: 10,
          }}
        >
          <div style={{ animation: 'popIn 420ms cubic-bezier(.2,.9,.3,1.2) both', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2.2vh' }}>
            <img
              src="/intro/plaque.png"
              alt="Enter The Gauntlet — are you ready?"
              style={{ width: 'min(56vw, 620px)', objectFit: 'contain', filter: 'drop-shadow(0 8px 24px rgba(0,0,0,.7))' }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 'min(5vw, 60px)' }}>
              <button className="gx-choice" onMouseEnter={thud} onClick={() => { thud(); begin(); }} style={{ width: 'min(18vw, 200px)' }} aria-label="Yes">
                <img src="/intro/yes.png" alt="Yes" />
              </button>
              <button className="gx-choice" onMouseEnter={thud} onClick={() => { thud(); setNagged((n) => n + 1); }} style={{ width: 'min(18vw, 200px)' }} aria-label="No">
                <img src="/intro/no.png" alt="No" />
              </button>
            </div>
          </div>
          {nagged > 0 && (
            <div
              key={nagged}
              style={{ fontFamily: 'Inter, sans-serif', fontSize: 'clamp(13px,1.6vw,18px)', letterSpacing: '0.06em', color: '#ff7a4a', textShadow: '0 2px 10px rgba(0,0,0,.9)', animation: 'nagShake 420ms ease both' }}
            >
              {['The Gauntlet doesn’t take cowards. Click YES.',
                'Wrong answer. There’s only one way in.',
                'Still no? The lava’s waiting either way.',
                'You’ll click YES eventually.'][Math.min(nagged - 1, 3)]}
            </div>
          )}
        </div>
      )}

      {/* Mute toggle (visible once playing). */}
      {started && (
        <button
          onClick={() => { const v = videoRef.current; if (v) { v.muted = !v.muted; setMuted(v.muted); v.play().catch(() => {}); } if (bedRef.current) bedRef.current.muted = !bedRef.current.muted; }}
          style={{ position: 'fixed', left: 16, bottom: 14, background: 'none', border: 'none', color: '#fff', fontSize: 20, opacity: 0.65, cursor: 'pointer', zIndex: 5 }}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      )}

      {/* Skip ▸ */}
      {started && (
        <button
          onClick={() => onComplete?.()}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          style={{ position: 'fixed', right: 12, bottom: 12, background: 'none', border: 'none', color: '#fff', fontFamily: 'Inter, sans-serif', fontSize: 16, letterSpacing: '0.05em', cursor: 'pointer', opacity: hover ? 1 : 0.6, transition: 'opacity 200ms ease', zIndex: 5 }}
        >
          Skip ▸
        </button>
      )}
    </div>
  );
}
