// ===========================================================================
//  AUDIO HOOKS
//  All no-op until real files are dropped into /public/assets/audio and
//  registered in SOUND_FILES / MUSIC_FILES below + loaded in BootScene.
//  Call playSound('hit_light') / playMusic('fight_theme') anywhere.
// ===========================================================================

// TODO: when audio arrives, map keys -> filenames here and load in BootScene.
// Every key below is already wired with a playSound() call; each no-ops until
// its file is added here.
export const SOUND_FILES = {
  // --- announcer VO (real spoken clips; playAnnouncer prefers these over synth) ---
  vo_round_one: 'vo_round_one.mp3',
  vo_fight: 'vo_fight.mp3',
  vo_high_t: 'vo_high_t.mp3',
  vo_posterized: 'vo_posterized.mp3',
  vo_ko: 'vo_ko.mp3',
  // --- shared combat ---
  // hit_light: 'hit_light.wav',
  // hit_heavy: 'hit_heavy.wav',
  // super: 'super.wav',
  // ko: 'ko.wav',
  // crowd: 'crowd.wav',
  // jump: 'jump.wav',
  // --- Jon ---
  // squeak: 'squeak.wav',            // also synthesized in playSqueak()
  // taunt: 'robux.wav',
  // --- Jevic "Coach" ---
  // whistle: 'whistle.mp3',          // Summon the Team
  // alley_oop_swoosh: 'alley_oop_swoosh.mp3', // ball entering on the super
  // dunk_impact: 'dunk_impact.mp3',  // slam connect
  // crowd_cheer: 'crowd_cheer.mp3',  // super wind-up + impact
  // basketball_bounce: 'basketball_bounce.mp3', // light/heavy accent
  // pep_talk_yell: 'pep_talk_yell.mp3', // taunt
  // coach_grunt_hit: 'coach_grunt_hit.mp3', // taking damage
};

export const MUSIC_FILES = {
  fight_theme: 'fight_theme.mp3', // 60s seamless loop (Pagan Medieval battle)
};

// The active Phaser scene used to play sounds. Set once in BootScene.
let soundScene = null;
let currentMusic = null;

export function registerSoundScene(scene) {
  soundScene = scene;
}

export function playSound(key, config = {}) {
  // Prefer a real registered asset; otherwise synthesize combat SFX (Web Audio)
  // so fights/hits are audible with zero asset files. Real files can be dropped
  // into SOUND_FILES later and they'll take precedence automatically.
  if (soundScene && soundScene.cache.audio.exists(key)) {
    soundScene.sound.play(key, config);
    return;
  }
  synthSfx(key, config.volume);
}

export function playMusic(key, config = { loop: true, volume: 0.5 }) {
  if (!soundScene || !soundScene.cache.audio.exists(key)) return; // no-op
  if (currentMusic) currentMusic.stop();
  currentMusic = soundScene.sound.add(key, config);
  currentMusic.play();
}

export function stopMusic() {
  if (currentMusic) {
    currentMusic.stop();
    currentMusic = null;
  }
}

// ---------------------------------------------------------------------------
//  Synthesized SFX (Web Audio) — no asset files needed.
//  Used for Jon's squeaky shoes so the demo room can hear them immediately.
//  TODO: if a real squeak.wav is added + registered, prefer playSound('squeak').
// ---------------------------------------------------------------------------
let audioCtx = null;
function getCtx() {
  // Prefer Phaser's own Web Audio context: it's unlocked by Phaser's built-in
  // gesture handling, so our synthesized SFX ride on an already-running context
  // instead of a private one that stays suspended (which is why only the HTML
  // <audio> music was audible before).
  if (soundScene && soundScene.sound && soundScene.sound.context) {
    const c = soundScene.sound.context;
    if (c.state === 'suspended') c.resume();
    return c;
  }
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// Resume the audio context on a user gesture (belt-and-suspenders unlock).
export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume();
}

// --- synthesized combat SFX --------------------------------------------------
// A burst of filtered white noise (impacts, whooshes).
function noiseBurst(ctx, t, dur, { type = 'highpass', freq = 2000, q = 0.7, vol = 0.3 }) {
  const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.value = freq;
  filt.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + dur);
}

// A pitched tone with optional pitch glide (thumps, booms, blips).
function tone(ctx, t, { type = 'sine', f0, f1, dur, vol }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Map a sound key to a synthesized effect. Unknown keys are silent (no-op).
function synthSfx(key, vol = 1) {
  const ctx = getCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  const v = (x) => x * vol;
  switch (key) {
    case 'hit_light': // quick slap
      noiseBurst(ctx, t, 0.09, { type: 'highpass', freq: 1800, vol: v(0.28) });
      tone(ctx, t, { type: 'square', f0: 520, f1: 170, dur: 0.07, vol: v(0.12) });
      break;
    case 'hit_heavy': // beefy thwack
      noiseBurst(ctx, t, 0.16, { type: 'bandpass', freq: 850, q: 0.6, vol: v(0.34) });
      tone(ctx, t, { type: 'sine', f0: 165, f1: 55, dur: 0.18, vol: v(0.5) });
      break;
    case 'super': // big impact boom
      noiseBurst(ctx, t, 0.3, { type: 'lowpass', freq: 1300, vol: v(0.4) });
      tone(ctx, t, { type: 'sawtooth', f0: 200, f1: 48, dur: 0.35, vol: v(0.38) });
      tone(ctx, t, { type: 'sine', f0: 90, f1: 38, dur: 0.42, vol: v(0.5) });
      break;
    case 'ko': // downward splat
      tone(ctx, t, { type: 'sawtooth', f0: 400, f1: 60, dur: 0.5, vol: v(0.32) });
      noiseBurst(ctx, t + 0.04, 0.26, { type: 'lowpass', freq: 600, vol: v(0.3) });
      break;
    case 'jump': // soft whiff up
      tone(ctx, t, { type: 'sine', f0: 300, f1: 640, dur: 0.12, vol: v(0.1) });
      break;
    case 'whoosh': // attack swing
      noiseBurst(ctx, t, 0.13, { type: 'bandpass', freq: 1400, q: 1.3, vol: v(0.14) });
      break;
    case 'block': // dull guard tick
      noiseBurst(ctx, t, 0.06, { type: 'lowpass', freq: 480, vol: v(0.2) });
      tone(ctx, t, { type: 'square', f0: 200, f1: 120, dur: 0.05, vol: v(0.12) });
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
//  Synthesized ANNOUNCER (Web Audio) — deep MK-style hype calls, no VO assets.
//  One "vox" stab per syllable: detuned saws through vowel formant bandpasses
//  with a punchy envelope + slight downward glide for gravitas.
// ---------------------------------------------------------------------------
function voxSyllable(ctx, t, { f0 = 120, dur = 0.2, vol = 0.5, formant = 720, open = 1 }) {
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(vol, t + 0.025);
  out.gain.setValueAtTime(vol, t + dur * 0.55);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(ctx.destination);

  // two vowel formants (bandpass) → growly, voice-like body
  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass'; f1.frequency.value = formant; f1.Q.value = 7;
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass'; f2.frequency.value = formant * (2.0 + open * 0.6); f2.Q.value = 9;
  f1.connect(out);
  f2.connect(out);

  // detuned sawtooth pair for a thick chord-less growl + a sub sine for weight
  [-7, 6].forEach((det) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.detune.value = det;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f0 * 0.82), t + dur); // gravitas dip
    o.connect(f1); o.connect(f2);
    o.start(t); o.stop(t + dur + 0.03);
  });
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(f0, t);
  sub.frequency.exponentialRampToValueAtTime(Math.max(35, f0 * 0.8), t + dur);
  sub.connect(out);
  sub.start(t); sub.stop(t + dur + 0.03);
}

// Announcer phrase cues → a rhythm of syllable stabs. Deep (~110-140Hz).
const ANNOUNCER_CUES = {
  round_one: [
    { f0: 130, dur: 0.22, formant: 700, gap: 0.26 }, // ROUND
    { f0: 116, dur: 0.34, formant: 620, gap: 0 },    // ONE (held)
  ],
  fight: [{ f0: 120, dur: 0.5, formant: 760, open: 1.4, vol: 0.62 }], // FIIIGHT
  high_t: [
    { f0: 128, dur: 0.5, formant: 900, open: 1.6, vol: 0.6 }, // HIIIGH
    { f0: 150, dur: 0.26, formant: 1300, open: 1.8, gap: 0.1 }, // T
  ],
  posterized: [
    { f0: 138, dur: 0.18, formant: 700, gap: 0.19 }, // POS
    { f0: 130, dur: 0.16, formant: 760, gap: 0.17 }, // TER
    { f0: 120, dur: 0.4, formant: 640, open: 1.3 },  // IZED
  ],
  ko: [
    { f0: 150, dur: 0.2, formant: 1000, open: 1.6, gap: 0.22, vol: 0.6 }, // KAY
    { f0: 120, dur: 0.42, formant: 600, open: 1.2, vol: 0.62 },           // OHHH
  ],
};

// Play a deep announcer call by cue key (e.g. 'round_one', 'fight', 'high_t').
export function playAnnouncer(key) {
  const cue = ANNOUNCER_CUES[key];
  if (!cue) return;
  // prefer a real registered VO asset if one is ever added
  if (soundScene && soundScene.cache.audio.exists(`vo_${key}`)) {
    soundScene.sound.play(`vo_${key}`, { volume: 0.9 });
    return;
  }
  const ctx = getCtx();
  if (!ctx) return;
  let t = ctx.currentTime + 0.02;
  for (const syl of cue) {
    voxSyllable(ctx, t, { f0: syl.f0, dur: syl.dur, vol: syl.vol ?? 0.55, formant: syl.formant, open: syl.open ?? 1 });
    t += (syl.gap != null ? syl.gap : syl.dur + 0.04);
  }
}

// A short rubber-shoe squeak: quick upward pitch chirp on a triangle wave.
export function playSqueak(volume = 0.12) {
  // prefer a real asset if one was registered
  if (soundScene && soundScene.cache.audio.exists('squeak')) {
    soundScene.sound.play('squeak', { volume: volume * 4 });
    return;
  }
  const ctx = getCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  // chirp up then snap down — that classic sneaker squeak
  const base = 900 + Math.random() * 250;
  osc.frequency.setValueAtTime(base, t);
  osc.frequency.exponentialRampToValueAtTime(base * 2.1, t + 0.05);
  osc.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.12);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.14);
}
