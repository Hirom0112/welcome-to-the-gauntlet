// Post-match overlay drawn over the frozen Phaser win celebration.
// "PLAY AGAIN" plaque (breathing, same as the intro title banner) + YES / NO.
type Props = { onYes: () => void; onNo: () => void };

export default function PlayAgain({ onYes, onNo }: Props) {
  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: '4vh',
        // keep the lava scene visible behind the prompt — only a soft vignette
        background: 'radial-gradient(circle at center, rgba(0,0,0,0.0) 35%, rgba(0,0,0,0.42) 100%)',
        animation: 'paFade 500ms ease both',
      }}
    >
      <style>{`
        @keyframes paFade { from { opacity:0 } to { opacity:1 } }
        @keyframes paBreath {
          0%,100% { transform:scale(1);    filter:drop-shadow(0 6px 14px rgba(0,0,0,.6)) drop-shadow(0 0 14px rgba(255,90,30,.35)); }
          50%     { transform:scale(1.045); filter:drop-shadow(0 6px 14px rgba(0,0,0,.6)) drop-shadow(0 0 30px rgba(255,120,40,.75)); }
        }
        .pa-choice { background:none; border:0; padding:0; cursor:pointer; transition:transform 140ms ease, filter 140ms ease; }
        .pa-choice img { display:block; width:100%; height:auto; }
        .pa-choice:hover  { transform:scale(1.09); filter:drop-shadow(0 0 16px rgba(255,150,40,.85)) brightness(1.12); }
        .pa-choice:active { transform:scale(0.97); filter:drop-shadow(0 0 10px rgba(255,120,30,.7)); }
      `}</style>

      <img
        src="/select/playagain.png"
        alt="Play again?"
        style={{ width: 'min(56vw, 600px)', objectFit: 'contain', animation: 'paBreath 2.2s ease-in-out infinite' }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 'min(6vw, 70px)' }}>
        <button className="pa-choice" onClick={onYes} style={{ width: 'min(20vw, 230px)' }} aria-label="Yes">
          <img src="/select/yes.png" alt="Yes" />
        </button>
        <button className="pa-choice" onClick={onNo} style={{ width: 'min(20vw, 230px)' }} aria-label="No">
          <img src="/select/no.png" alt="No" />
        </button>
      </div>
    </div>
  );
}
