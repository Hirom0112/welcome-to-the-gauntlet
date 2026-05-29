import { useRef, useState } from 'react';
import { characters, characterOrder } from '../config/characters.js';
import NetClient from '../net/NetClient.js';
import { setNetSession } from '../net/session.js';

// React character-select. Lands here from the cinematic ("press any key").
// Pick YOUR fighter, then either Fight the CPU or connect to another player
// with a 4-char session code (real online play via Colyseus).
type Picks = { p1: string; p2: string; cpu?: boolean; cpuP1?: boolean; online?: boolean; seat?: string };
type Props = { onConfirm: (picks: Picks) => void };

const EMBER = '#ff6a1a';
const P1 = '#3a86ff';
const P2 = '#ff5a5a';

function randomCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

export default function CharacterSelect({ onConfirm }: Props) {
  const [you, setYou] = useState<string>(characterOrder[0]);
  const opponent = characterOrder.find((k) => k !== you) ?? characterOrder[1] ?? you;
  const [code, setCode] = useState('');
  const [lobby, setLobby] = useState<{ role: 'host' | 'join'; code: string } | null>(null);
  const [status, setStatus] = useState<string>(''); // online error / progress line
  const netRef = useRef<NetClient | null>(null);
  const busy = !!lobby;

  const fightCpu = () => onConfirm({ p1: you, p2: opponent, cpu: true, cpuP1: false });
  const watchCpu = () => onConfirm({ p1: you, p2: opponent, cpu: true, cpuP1: true }); // both bots

  // --- online: connect to a Colyseus room by code, then drop into the fight ---
  const connect = async (role: 'host' | 'join', c: string) => {
    setStatus('');
    setLobby({ role, code: c });
    const net = new NetClient();
    netRef.current = net;
    try {
      // Each side announces ITS chosen fighter; the host becomes p1, guest p2.
      const { seat, p1, p2 } = await net.connect(c, you);
      setNetSession(net);
      onConfirm({ p1, p2, online: true, seat });
    } catch (err) {
      setStatus('Could not connect. Check the code and that the server is up.');
      setLobby(null);
      net.leave();
      netRef.current = null;
    }
  };
  const host = () => { const c = randomCode(); setCode(c); connect('host', c); };
  const join = () => { const c = code.trim().toUpperCase(); if (c.length === 4) connect('join', c); };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, overflow: 'hidden',
        background: '#0a0608',
        fontFamily: 'Inter, system-ui, sans-serif', color: '#f4ede6',
      }}
    >
      {/* Looping volcanic video backdrop, then a light readability scrim. */}
      <video
        src="/assets/bg/volcano_bg.mp4"
        autoPlay loop muted playsInline
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'saturate(1.25) brightness(1.05)', zIndex: 0 }}
      />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(rgba(8,5,8,0.30), rgba(10,4,10,0.55))', zIndex: 0 }} />

      <style>{`
        @font-face{font-family:'Bebas Neue';src:url('/assets/fonts/BebasNeue-Regular.ttf') format('truetype');font-display:swap;}
        @keyframes slideL{from{transform:translateX(-440px);opacity:0}to{transform:translateX(0);opacity:1}}
        @keyframes slideR{from{transform:translateX(440px);opacity:0}to{transform:translateX(0);opacity:1}}
        @keyframes fightGlow{0%,100%{box-shadow:0 0 16px rgba(255,106,26,.5)}50%{box-shadow:0 0 38px rgba(255,106,26,.95)}}
        @keyframes statBreath{0%,100%{filter:brightness(1)}50%{filter:brightness(1.35)}}
        @keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
      `}</style>

      {/* Centered title text. */}
      <img
        src="/select/title_text.png"
        alt="Choose your fighter"
        style={{
          position: 'relative', zIndex: 2, display: 'block',
          width: 'min(60vw, 720px)', maxHeight: '12vh', height: 'auto', objectFit: 'contain',
          margin: '8px auto 0',
          imageRendering: 'pixelated',
          filter: 'drop-shadow(0 0 26px rgba(255,106,26,.45))',
        }}
      />

      <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', gap: 'min(6vw, 90px)', marginTop: '2vh', flexWrap: 'wrap' }}>
        {characterOrder.map((key, i) => (
          <Card
            key={key}
            data={characters[key]}
            side={i === 0 ? 'L' : 'R'}
            mine={you === key}
            badge={you === key ? 'YOU' : 'OPPONENT'}
            onSelect={() => setYou(key)}
            cardKey={key}
          />
        ))}
      </div>

      <ControlsLegend />

      {/* FIGHT THE CPU — dead-center at the bottom, with a small "watch bots" button beside it. */}
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 22, zIndex: 3, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, pointerEvents: 'none' }}>
        <button
          onClick={fightCpu}
          style={{
            pointerEvents: 'auto',
            fontFamily: "'Bebas Neue', sans-serif", fontSize: 30, letterSpacing: '0.14em',
            color: '#fff', width: 240, height: 62, cursor: 'pointer',
            background: 'rgba(0,0,0,0.62)', border: `2px solid ${EMBER}`, borderRadius: 10,
            animation: 'fightGlow 1.4s ease-in-out infinite',
          }}
        >
          FIGHT THE CPU
        </button>
        <button
          onClick={watchCpu}
          title="Watch the two CPUs fight each other"
          style={{
            pointerEvents: 'auto',
            fontFamily: "'Bebas Neue', sans-serif", fontSize: 15, letterSpacing: '0.1em',
            color: '#cbb6a4', height: 62, padding: '0 12px', cursor: 'pointer', lineHeight: 1.1,
            background: 'rgba(0,0,0,0.5)', border: '2px solid rgba(255,255,255,0.22)', borderRadius: 10,
          }}
        >
          👁 WATCH<br />CPU v CPU
        </button>
      </div>

      {/* CONNECT WITH SOMEONE — pinned to the bottom-right. */}
      <div style={{
        position: 'fixed', bottom: 16, right: 16, zIndex: 3,
        background: 'rgba(10,7,9,0.72)', backdropFilter: 'blur(3px)',
        border: `1px solid ${P1}`, borderRadius: 12, padding: '10px 14px',
        boxShadow: `0 0 16px ${P1}44`, width: 320, textAlign: 'center',
      }}>
        <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 17, letterSpacing: '0.12em', color: '#cfe0ff', marginBottom: 7 }}>
          CONNECT WITH SOMEONE
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 4))}
            placeholder="CODE"
            maxLength={4}
            style={{
              width: 92, height: 38, textAlign: 'center', letterSpacing: '0.3em',
              fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 18, fontWeight: 800,
              color: '#fff', background: '#11161f', border: '1px solid #3a4659', borderRadius: 8,
            }}
          />
          <button onClick={join} disabled={busy} style={lobbyBtn(P1, busy)}>JOIN</button>
          <button onClick={host} disabled={busy} style={lobbyBtn(EMBER, busy)}>HOST</button>
        </div>
        <div style={{ fontSize: 11, color: status ? '#ff8a6a' : '#bfae9e', marginTop: 7, lineHeight: 1.4 }}>
          {status
            ? status
            : lobby
            ? lobby.role === 'host'
              ? <>Share code <b style={{ color: '#ffd24a', letterSpacing: '0.2em' }}>{lobby.code}</b> · waiting for opponent…</>
              : <>Connecting to <b style={{ color: '#ffd24a', letterSpacing: '0.2em' }}>{lobby.code}</b>…</>
            : <span style={{ opacity: 0.8 }}>Host to get a code, or enter a friend’s code to join.</span>}
        </div>
        <div style={{ fontSize: 9.5, color: '#8a7a6c', marginTop: 4 }}>real-time online · first to 2 rounds wins</div>
      </div>
    </div>
  );
}

function lobbyBtn(color: string, disabled = false): React.CSSProperties {
  return {
    fontFamily: "'Bebas Neue', sans-serif", fontSize: 18, letterSpacing: '0.1em',
    color: '#fff', height: 38, padding: '0 16px', cursor: disabled ? 'default' : 'pointer',
    background: 'rgba(0,0,0,0.5)', border: `2px solid ${color}`, borderRadius: 8,
    opacity: disabled ? 0.5 : 1,
  };
}

function Card({ data, side, mine, badge, onSelect, cardKey }: any) {
  const bars = data.bars || { power: 50, speed: 50, defense: 50, special: 50 };
  const isL = side === 'L';
  const frame = isL ? '/select/frame_p1.png' : '/select/frame_p2.png';
  return (
    // Aspect ratio matches the frame art (816x1291) so the frame scales uniformly
    // — no stretching, ornate corners stay crisp. Click to pick YOUR fighter.
    <div
      onClick={onSelect}
      style={{
        // sized by viewport height so the cards fill more of the screen but never
        // overflow; width follows the frame aspect ratio.
        position: 'relative', height: 'min(68vh, 720px)', width: 'auto', aspectRatio: '816 / 1291',
        cursor: 'pointer',
        // glow the card you've chosen
        filter: mine
          ? `drop-shadow(0 0 22px ${EMBER}) drop-shadow(0 14px 26px rgba(0,0,0,0.55))`
          : 'drop-shadow(0 14px 26px rgba(0,0,0,0.55))',
        transform: mine ? 'scale(1.02)' : 'scale(0.97)',
        opacity: mine ? 1 : 0.86,
        transition: 'transform 180ms ease, opacity 180ms ease, filter 180ms ease',
        animation: `${isL ? 'slideL' : 'slideR'} 600ms ease-out ${isL ? 0 : 200}ms both`,
      }}
    >
      {/* Dark card fill = the frame's measured opening, bled ~1.5% outward so it tucks
          UNDER the metal inner lip (no background gap). Opening (measured from the PNG):
          left ~20%, right ~18.6%, top ~13.6%, bottom ~13.3%. inset order: T R B L. */}
      <div style={{
        position: 'absolute', inset: '12% 17% 11.5% 18.5%', borderRadius: 8,
        background: isL
          ? 'linear-gradient(180deg, #16294a 0%, #0b1322 100%)'
          : 'linear-gradient(180deg, #3e1616 0%, #1d0909 100%)',
      }} />
      {/* content sits just INSIDE the opening (opening insets + ~2% padding). T R B L. */}
      <div style={{
        position: 'absolute', inset: '15.5% 20.5% 14.5% 22%', zIndex: 1,
        display: 'flex', flexDirection: 'column',
      }}>
        <div style={{
          flex: '0 0 42%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'radial-gradient(circle at 50% 42%, rgba(255,106,26,0.16), rgba(0,0,0,0) 70%)',
        }}>
          {/* portrait — crisp pixels, gentle breathing (origin at feet so the chest rises) */}
          <img
            src={`/assets/sprites/${cardKey}/portrait.png`}
            alt={data.name}
            style={{
              maxHeight: '100%', maxWidth: '92%', width: 'auto', imageRendering: 'pixelated',
              filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.6))',
              transformOrigin: '50% 100%',
              animation: `breathe 3s ease-in-out ${isL ? 0 : 1.5}s infinite`,
            }}
          />
        </div>

        <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 34, lineHeight: 1, letterSpacing: '0.06em', color: '#ffdd55', textAlign: 'center', textShadow: '0 2px 6px rgba(0,0,0,0.7)', marginTop: 4 }}>
          {data.name.toUpperCase()}
        </div>
        <div style={{ fontStyle: 'italic', textAlign: 'center', color: '#e8c7ac', opacity: 0.85, fontSize: 12, minHeight: 18, marginBottom: 8 }}>
          {data.tagline}
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <StatBar label="POWER" value={bars.power} icon="💥" delay={0} />
          <StatBar label="SPEED" value={bars.speed} icon="⚡" delay={0.3} />
          <StatBar label="DEFENSE" value={bars.defense} icon="🛡" delay={0.6} />
          <StatBar label="SPECIAL" value={bars.special} icon="🔥" delay={0.9} />
        </div>

        {/* YOU / OPPONENT badge (click the card to switch which fighter is yours) */}
        <div style={{
          textAlign: 'center', fontFamily: "'Bebas Neue', sans-serif", fontSize: 22,
          letterSpacing: '0.16em', padding: '6px 0',
          color: mine ? '#fff' : '#d8c4b0',
          background: mine ? `linear-gradient(180deg, ${EMBER}, #c4500a)` : 'rgba(255,255,255,0.06)',
          border: `2px solid ${mine ? EMBER : 'rgba(255,255,255,0.18)'}`, borderRadius: 8,
          boxShadow: mine ? `0 0 14px ${EMBER}88` : 'none',
        }}>
          {badge}
        </div>
      </div>

      {/* frame art overlaid ON TOP (z-index 2), 1:1 with the container, no transform.
          pointer-events:none so the buttons beneath stay clickable. */}
      <img src={frame} alt="" aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 2, pointerEvents: 'none' }} />
    </div>
  );
}

function StatBar({ label, value, icon, delay = 0 }: { label: string; value: number; icon: string; delay?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, margin: '5px 0' }}>
      <span style={{ width: 56, fontSize: 10.5, letterSpacing: '0.08em', color: '#cbb6a4' }}>{label}</span>
      {/* small molten icon disc */}
      <span style={{
        width: 16, height: 16, flexShrink: 0, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9,
        background: 'radial-gradient(circle at 50% 35%, #ffd27a, #e2520a 70%, #7a1c00)',
        boxShadow: '0 0 4px rgba(255,120,30,0.7), inset 0 -1px 2px rgba(0,0,0,0.5)',
      }}>{icon}</span>
      {/* molten segmented bar: dark segmented track + glowing lava fill with bright tip */}
      <div style={{
        flex: 1, height: 11, borderRadius: 3, overflow: 'hidden',
        background: 'repeating-linear-gradient(90deg, #2c0a07 0 11px, #170503 11px 13px)',
        boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.7)',
      }}>
        <div style={{
          width: `${value}%`, height: '100%', borderRadius: 3,
          background:
            'repeating-linear-gradient(90deg, rgba(0,0,0,0.30) 0 11px, rgba(0,0,0,0) 11px 13px),' +
            'linear-gradient(90deg, #7a1400 0%, #ff5a00 55%, #ffc24a 88%, #fff3cf 100%)',
          boxShadow: '0 0 8px rgba(255,140,30,0.9), inset -3px 0 6px rgba(255,255,210,0.7)',
          animation: `statBreath 2.6s ease-in-out ${delay}s infinite`,
        }} />
      </div>
    </div>
  );
}

// A single keycap.
function Key({ k, wide }: { k: string; wide?: boolean }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: wide ? 30 : 22, height: 22, padding: '0 5px', boxSizing: 'border-box',
      fontSize: 12, fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace', fontWeight: 800,
      color: '#fff', background: 'linear-gradient(180deg, #3c424f 0%, #20242d 100%)',
      border: '1px solid rgba(255,255,255,0.28)', borderRadius: 4,
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.30), 0 1px 2px rgba(0,0,0,0.55)',
    }}>{k}</span>
  );
}

// 3x2 move cluster: up centered on top, left/down/right beneath (WASD or arrows).
function MoveCluster({ up, left, down, right }: Record<string, string>) {
  const cell = { display: 'flex', justifyContent: 'center' } as const;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 22px)', gap: 3 }}>
      <span /><div style={cell}><Key k={up} /></div><span />
      <div style={cell}><Key k={left} /></div><div style={cell}><Key k={down} /></div><div style={cell}><Key k={right} /></div>
    </div>
  );
}

// 2×2 arcade attack pad: LP/HP on top, LK/HK below.
function AttackPad({ lp, hp, lk, hk }: Record<string, string>) {
  const cell = { display: 'flex', alignItems: 'center', gap: 4 } as const;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, auto)', gap: '3px 8px' }}>
      <div style={cell}><Key k={lp} /><span style={lbl}>LP</span></div>
      <div style={cell}><Key k={hp} /><span style={lbl}>HP</span></div>
      <div style={cell}><Key k={lk} /><span style={lbl}>LK</span></div>
      <div style={cell}><Key k={hk} /><span style={lbl}>HK</span></div>
    </div>
  );
}
const lbl = { fontSize: 10, color: '#e8ddd2', fontWeight: 700 } as const;

// One shared control legend (online-only — every player uses the same keys).
function ControlsLegend() {
  const accent = P1;
  return (
    <div style={{
      position: 'fixed', bottom: 16, left: 16, zIndex: 3,
      background: 'rgba(10,7,9,0.72)', backdropFilter: 'blur(3px)',
      border: `1px solid ${accent}`, borderRadius: 12, padding: '8px 12px 9px',
      boxShadow: `0 0 16px ${accent}55, inset 0 1px 0 rgba(255,255,255,0.12)`,
      color: '#f4ede6', textAlign: 'left', maxWidth: 360,
    }}>
      <div style={{
        fontFamily: "'Bebas Neue', sans-serif", fontSize: 18, letterSpacing: '0.12em',
        color: accent, marginBottom: 6, textShadow: '0 1px 2px rgba(0,0,0,0.7)',
      }}>
        CONTROLS
      </div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <MoveCluster up="W" left="A" down="S" right="D" />
          <span style={{ fontSize: 9.5, letterSpacing: '0.08em', color: '#cbb6a4' }}>MOVE / JUMP / DUCK</span>
          <span style={{ fontSize: 9, color: '#9a8b7c' }}>(or arrow keys)</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 14 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Key k="J" /><span style={{ fontSize: 11, color: '#fff', fontWeight: 700 }}>PUNCH</span></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Key k="K" /><span style={{ fontSize: 11, color: '#fff', fontWeight: 700 }}>KICK</span></span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Key k="L" /><span style={{ fontSize: 10.5, color: '#ffcf8a', fontWeight: 700 }}>SPECIAL / SUPER</span></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Key k="Space" wide /><span style={{ fontSize: 10.5, color: '#9fd0ff', fontWeight: 700 }}>BLOCK</span></span>
          </div>
        </div>
      </div>
      <div style={{ fontSize: 9.5, marginTop: 7, color: '#cbb6a4', lineHeight: 1.4 }}>
        Duck + J = <b style={{ color: '#fff' }}>UPPERCUT</b> · Duck + K = <b style={{ color: '#fff' }}>SWEEP</b> · Jump + attack = overhead
      </div>
    </div>
  );
}

// Glassy beveled pill — P1 (blue) / P2 (red) / BOT (ember + robot).
function SlotButton({ label, active, color, icon, onClick }: any) {
  const activeGrad: Record<string, string> = {
    [P1]: 'linear-gradient(180deg, #6ba2ff, #2d6fe0)',
    [P2]: 'linear-gradient(180deg, #ff8f8f, #e23b3b)',
    [EMBER]: 'linear-gradient(180deg, #ffb066, #ef7a1a)',
  };
  return (
    <button
      onClick={onClick}
      style={{
        flex: 1, height: 38, borderRadius: 9, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
        fontFamily: "'Bebas Neue', sans-serif", fontSize: 18, letterSpacing: '0.07em',
        color: active ? '#fff' : '#dfe3ea',
        background: active ? activeGrad[color] : 'linear-gradient(180deg, #4b5160 0%, #2c303a 52%, #1b1e25 100%)',
        border: `1px solid ${active ? color : 'rgba(255,255,255,0.22)'}`,
        boxShadow: active
          ? `inset 0 1px 0 rgba(255,255,255,0.45), 0 0 14px ${color}aa`
          : 'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -2px 4px rgba(0,0,0,0.55), 0 2px 4px rgba(0,0,0,0.4)',
        textShadow: '0 1px 2px rgba(0,0,0,0.7)',
        transition: 'all 140ms ease',
      }}
    >
      {icon && <span style={{ fontSize: 13 }}>🤖</span>}
      {label}
    </button>
  );
}
