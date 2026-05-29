import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, useLoader } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import gsap from 'gsap';
import * as THREE from 'three';

// ===========================================================================
//  IntroScene — cinematic cold open for "Welcome to Gauntlet".
//  Narrative (one GSAP timeline, scored to cinematic.mp3):
//    1. Blackmark Studio logo holds, then the rocket ignites and flies off.
//    2. POV pushes through ONE scorched-earth image (tilts up as it zooms).
//    3. White flash on the climax cuts to the standoff reference frame.
//    4. "WELCOME TO THE GAUNTLET" / "PRESS ANY KEY" — waits for input.
//  Everything animated lives INSIDE the Canvas (logo + flash are 3D planes).
// ===========================================================================

type Props = { onComplete?: () => void };

const TEX = {
  logo: '/assets/bg/blackmark_logo.png',
  // was dystopia.png (removed — visible AI watermark); reuse the clean lava arena
  // plate for the Phase-2 "push through the wasteland" beat in this R3F fallback.
  dystopia: '/assets/bg/lava_stage.png',
  standoff: '/assets/bg/standoff_ref.png',
};

// timeline beats (seconds) — snappy ~9.5s cold open
const T = {
  logoHold: 2.0,
  launch: 2.2,
  rollStart: 3.4,
  rollEnd: 8.0,
  flash: 8.2,
  arrive: 8.9,
  end: 9.5,
};

export default function IntroScene({ onComplete }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const skipRef = useRef<() => void>(() => {});
  const [skipHover, setSkipHover] = useState(false);
  const [muted, setMuted] = useState(false);
  const [arrived, setArrived] = useState(false);
  const doneRef = useRef(false);

  const start = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onComplete?.();
  };

  // Try to autoplay WITH sound; if the browser blocks it, fall back to muted
  // and unmute on the first user gesture (key or click).
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = 0.7;
    a.muted = false;
    a.play().then(() => setMuted(false)).catch(() => {
      a.muted = true;
      setMuted(true);
      a.play().catch(() => {});
    });
    const unlock = () => {
      a.muted = false;
      setMuted(false);
      a.play().catch(() => {});
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Once landed on the standoff, any key / click starts the game.
  useEffect(() => {
    if (!arrived) return;
    const go = () => start();
    window.addEventListener('keydown', go);
    window.addEventListener('pointerdown', go);
    return () => {
      window.removeEventListener('keydown', go);
      window.removeEventListener('pointerdown', go);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived]);

  const toggleMute = () => {
    const a = audioRef.current;
    if (!a) return;
    a.muted = !a.muted;
    setMuted(a.muted);
    if (!a.muted) a.play().catch(() => {});
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden' }}>
      <style>{`
        @font-face { font-family:'Bebas Neue'; src:url('/assets/fonts/BebasNeue-Regular.ttf') format('truetype'); font-display:swap; }
        @keyframes gauntletPulse { 0%,100%{opacity:.55} 50%{opacity:1} }
      `}</style>

      <Canvas camera={{ position: [0, 0, 10], fov: 50 }} gl={{ antialias: true }}>
        <color attach="background" args={['#08050a']} />
        <fog attach="fog" args={['#1a0a06', 20, 90]} />
        <Director onComplete={start} onArrive={() => setArrived(true)} skipRef={skipRef} />
      </Canvas>

      {/* End-frame title + prompt (fade in once we land on the standoff) */}
      <div
        style={{
          position: 'absolute', top: '7%', left: 0, right: 0, textAlign: 'center',
          fontFamily: "'Bebas Neue', 'Arial Black', sans-serif",
          fontSize: 'clamp(34px, 6vw, 78px)', letterSpacing: '0.12em', color: '#fff',
          textShadow: '0 0 30px rgba(255,106,26,0.65)', pointerEvents: 'none',
          opacity: arrived ? 1 : 0, transition: 'opacity 700ms ease 200ms',
        }}
      >
        WELCOME TO THE GAUNTLET
      </div>
      <div
        style={{
          position: 'absolute', bottom: '8%', left: 0, right: 0, textAlign: 'center',
          fontFamily: "'Bebas Neue', 'Arial Black', sans-serif",
          fontSize: 'clamp(20px, 3vw, 36px)', letterSpacing: '0.22em', color: '#ffd9a8',
          textShadow: '0 0 18px rgba(0,0,0,0.8)', pointerEvents: 'none',
          opacity: arrived ? 1 : 0, transition: 'opacity 700ms ease 600ms',
          animation: arrived ? 'gauntletPulse 1.6s ease-in-out infinite' : 'none',
        }}
      >
        LET'S FIGHT · PRESS ANY KEY TO START
      </div>

      <audio ref={audioRef} src="/assets/audio/cinematic.mp3" autoPlay preload="auto" />

      <button
        onClick={toggleMute}
        style={{
          position: 'fixed', left: 16, bottom: 14, background: 'none', border: 'none',
          color: '#fff', fontSize: 20, opacity: 0.65, cursor: 'pointer', padding: 6, zIndex: 5,
        }}
        title={muted ? 'Unmute' : 'Mute'}
      >
        {muted ? '🔇' : '🔊'}
      </button>

      <button
        onClick={() => skipRef.current()}
        onMouseEnter={() => setSkipHover(true)}
        onMouseLeave={() => setSkipHover(false)}
        style={{
          position: 'fixed', right: 12, bottom: 12, background: 'none', border: 'none',
          color: '#fff', fontFamily: 'Inter, sans-serif', fontSize: 16, letterSpacing: '0.05em',
          cursor: 'pointer', opacity: skipHover ? 1 : 0.6, transition: 'opacity 200ms ease', padding: 8, zIndex: 5,
        }}
      >
        Skip ▸
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Drifting ember field
// ---------------------------------------------------------------------------
function useEmberTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,225,160,1)');
    grd.addColorStop(0.35, 'rgba(255,140,40,0.9)');
    grd.addColorStop(1, 'rgba(255,80,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }, []);
}

function Embers({ count = 300 }: { count?: number }) {
  const tex = useEmberTexture();
  const ref = useRef<THREE.Points>(null!);
  const { pos, vel } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 60;
      pos[i * 3 + 1] = Math.random() * 30 - 8;
      pos[i * 3 + 2] = -Math.random() * 40 + 6;
      vel[i] = 1.5 + Math.random() * 5;
    }
    return { pos, vel };
  }, [count]);

  useFrame((_, dt) => {
    const attr = ref.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const t = performance.now() / 1000;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += vel[i] * dt;
      arr[i * 3] += Math.sin(t + i) * dt * 0.6;
      if (arr[i * 3 + 1] > 24) {
        arr[i * 3 + 1] = -8;
        arr[i * 3] = (Math.random() - 0.5) * 60;
        arr[i * 3 + 2] = -Math.random() * 40 + 6;
      }
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={pos} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        map={tex} size={0.65} transparent depthWrite={false}
        blending={THREE.AdditiveBlending} color="#ff8a3a" sizeAttenuation
      />
    </points>
  );
}

// fullscreen white flash, parented to the camera so it always fills view
function CameraFlash({ matRef }: any) {
  const { camera } = useThree();
  const ref = useRef<THREE.Mesh>(null!);
  useEffect(() => {
    const m = ref.current;
    camera.add(m);
    m.position.set(0, 0, -1);
    return () => { camera.remove(m); };
  }, [camera]);
  return (
    <mesh ref={ref} renderOrder={999}>
      <planeGeometry args={[4, 3]} />
      <meshBasicMaterial ref={matRef} color="#ffffff" transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
//  Director — owns the scene, camera rig, and the GSAP master timeline.
// ---------------------------------------------------------------------------
function Director({ onComplete, onArrive, skipRef }: any) {
  const { camera } = useThree();

  const [logoTex, dystoTex, standoffTex] = useLoader(THREE.TextureLoader, [
    TEX.logo, TEX.dystopia, TEX.standoff,
  ]);

  useMemo(() => {
    [logoTex, dystoTex, standoffTex].forEach((t) => (t.colorSpace = THREE.SRGBColorSpace));
    // crisp pixel edges on the pixel-art standoff
    standoffTex.magFilter = THREE.NearestFilter;
    standoffTex.minFilter = THREE.LinearMipmapLinearFilter;
    standoffTex.needsUpdate = true;
  }, [logoTex, dystoTex, standoffTex]);

  const logoAspect = logoTex.image ? logoTex.image.width / logoTex.image.height : 0.86;
  const soAspect = standoffTex.image ? standoffTex.image.width / standoffTex.image.height : 0.81;

  const cam = useMemo(() => ({ x: 0, y: 0, z: 10 }), []);
  const look = useMemo(() => ({ x: 0, y: 0, z: 0 }), []);
  const shake = useMemo(() => ({ i: 0 }), []);

  const logoRef = useRef<THREE.Mesh>(null!);
  const logoMatRef = useRef<any>(null!);
  const flashMatRef = useRef<any>(null!);
  const rocketRef = useRef<THREE.Group>(null!);
  const flameRef = useRef<THREE.Mesh>(null!);
  const dystoRef = useRef<THREE.Mesh>(null!);
  const standoffRef = useRef<THREE.Group>(null!);
  const bloomRef = useRef<any>(null!);
  const finishedRef = useRef(false);

  useFrame((_, dt) => {
    const s = shake.i;
    camera.position.set(
      cam.x + (Math.random() - 0.5) * s,
      cam.y + (Math.random() - 0.5) * s,
      cam.z + (Math.random() - 0.5) * s
    );
    camera.lookAt(look.x, look.y, look.z);
    if (flameRef.current && rocketRef.current?.visible) {
      flameRef.current.scale.setScalar(0.7 + Math.random() * 0.6);
    }
  });

  useEffect(() => {
    const arrive = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onArrive?.();
    };

    // reset to Phase-1 state
    Object.assign(cam, { x: 0, y: 0, z: 10 });
    Object.assign(look, { x: 0, y: 0, z: 0 });
    shake.i = 0;
    logoRef.current.visible = true;
    logoRef.current.scale.set(0.9, 0.9, 0.9);
    logoMatRef.current.opacity = 1;
    flashMatRef.current.opacity = 0;
    rocketRef.current.visible = false;
    rocketRef.current.position.set(0, 1.0, 1.0);
    dystoRef.current.visible = false;
    standoffRef.current.visible = false;

    const tl = gsap.timeline({ onComplete: arrive });

    // ===== PHASE 1: logo + rocket launch =====
    tl.to(logoRef.current.scale, { x: 1, y: 1, z: 1, duration: 1.0, ease: 'power2.out' }, 0);
    tl.call(() => { rocketRef.current.visible = true; }, [], T.logoHold);
    tl.to(rocketRef.current.position, { y: 34, duration: 1.8, ease: 'power2.in' }, T.launch);
    tl.to(logoMatRef.current, { opacity: 0, duration: 1.1, ease: 'power1.in' }, T.launch + 0.1);
    tl.call(() => { logoRef.current.visible = false; }, [], T.launch + 1.3);

    // ===== PHASE 2: push through ONE dystopia image (zoom + tilt up) =====
    tl.call(() => {
      rocketRef.current.visible = false;
      dystoRef.current.visible = true;
      Object.assign(cam, { x: 0, y: 0, z: 14 });
      Object.assign(look, { x: 0, y: -8, z: -40 }); // start low on the lava
    }, [], T.rollStart);
    const rollDur = T.rollEnd - T.rollStart;
    tl.to(cam, { x: 0, y: 1, z: 0, duration: rollDur, ease: 'power1.in' }, T.rollStart);     // push in
    tl.to(look, { x: 0, y: 5, z: -40, duration: rollDur, ease: 'power1.inOut' }, T.rollStart); // tilt up
    tl.to(shake, { i: 0.18, duration: 2.5 }, T.rollStart + 2);
    tl.to(shake, { i: 0.07, duration: 4 }, T.rollStart + 6);

    // white flash on the climax
    tl.to(flashMatRef.current, { opacity: 0.95, duration: 0.18, ease: 'power2.in' }, T.flash - 0.12);
    tl.to(flashMatRef.current, { opacity: 0, duration: 0.8, ease: 'power2.out' }, T.flash + 0.1);

    // ===== PHASE 3: land on the standoff (cut hidden by the flash) =====
    tl.call(() => {
      dystoRef.current.visible = false;
      standoffRef.current.visible = true;
      shake.i = 0;
      Object.assign(cam, { x: 0, y: 0, z: -4.0 });
      Object.assign(look, { x: 0, y: 0, z: -14 });
    }, [], T.flash);
    // slow push toward the fighters as the title/prompt fade in
    tl.to(cam, { z: -4.8, duration: 2.4, ease: 'power2.out' }, T.flash);
    tl.call(() => { onArrive?.(); }, [], T.arrive);
    if (bloomRef.current) {
      tl.to(bloomRef.current, { intensity: 3.0, duration: 0.2 }, T.flash);
      tl.to(bloomRef.current, { intensity: 1.2, duration: 1.4 }, T.flash + 0.3);
    }
    tl.to({}, { duration: Math.max(0.1, T.end - T.arrive) }, T.arrive);

    skipRef.current = () => { tl.totalProgress(1); onComplete?.(); };

    return () => tl.kill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <ambientLight intensity={0.5} />
      <pointLight position={[0, 1, 4]} intensity={2} color="#ff8a3a" />
      <Embers />
      <CameraFlash matRef={flashMatRef} />

      {/* Blackmark logo (Phase 1) */}
      <mesh ref={logoRef} position={[0, 0, 0]}>
        <planeGeometry args={[7 * logoAspect, 7]} />
        <meshBasicMaterial ref={logoMatRef} map={logoTex} transparent toneMapped={false} />
      </mesh>

      {/* rocket (Phase 1) */}
      <group ref={rocketRef} position={[0, 1.0, 1.0]} visible={false}>
        <mesh>
          <capsuleGeometry args={[0.32, 1.0, 8, 16]} />
          <meshStandardMaterial color="#d8d8e0" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.9, 0]}>
          <coneGeometry args={[0.32, 0.5, 16]} />
          <meshStandardMaterial color="#c0c0cc" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh ref={flameRef} position={[0, -1.0, 0]}>
          <coneGeometry args={[0.26, 1.2, 16, 1, true]} />
          <meshBasicMaterial color="#ff7a1a" transparent opacity={0.95} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <pointLight position={[0, -1.2, 0]} intensity={3} color="#ff6a1a" distance={6} />
      </group>

      {/* ONE dystopia image we push through (Phase 2) */}
      <mesh ref={dystoRef} position={[0, 0, -40]} visible={false}>
        <planeGeometry args={[120, 120]} />
        <meshBasicMaterial map={dystoTex} toneMapped={false} />
      </mesh>

      {/* standoff reference frame (Phase 3) */}
      <group ref={standoffRef} visible={false}>
        <mesh position={[0, 0, -14]}>
          <planeGeometry args={[9.6 * soAspect, 9.6]} />
          <meshBasicMaterial map={standoffTex} toneMapped={false} />
        </mesh>
      </group>

      <EffectComposer>
        <Bloom ref={bloomRef} intensity={1.2} luminanceThreshold={0.3} luminanceSmoothing={0.4} mipmapBlur />
        <Vignette offset={0.22} darkness={0.8} />
      </EffectComposer>
    </>
  );
}
