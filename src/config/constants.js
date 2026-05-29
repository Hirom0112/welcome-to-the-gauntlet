// Global game constants — tune fight feel here.

// Match the canvas to the actual window aspect so Phaser's FIT scale fills the
// screen edge-to-edge (no letterbox top/bottom OR sides). Height is the fixed
// design resolution; width follows the window ratio (clamped to a sane range so
// the arena is wide but never absurd on ultrawide displays).
const _winAspect =
  typeof window !== 'undefined' && window.innerHeight
    ? window.innerWidth / window.innerHeight
    : 16 / 9;
const _aspect = Math.max(1.5, Math.min(3.2, _winAspect)); // track the window so it fills edge-to-edge (incl. ultrawide)

export const GAME_HEIGHT = 900;
export const GAME_WIDTH = Math.round(GAME_HEIGHT * _aspect);

export const GROUND_Y = Math.round(GAME_HEIGHT * 0.86); // arena floor (~774)

export const COMBAT = {
  MAX_HP: 100,
  MAX_METER: 100,
  ROUND_TIME: 120, // seconds (2-minute rounds)

  LIGHT_DAMAGE: 5,
  HEAVY_DAMAGE: 12,
  SUPER_DAMAGE: 25,

  BLOCK_REDUCTION: 0.75, // 75% damage reduction while blocking

  // meter gained, as a fraction of damage involved
  METER_GAIN_DEALT: 1.0,
  METER_GAIN_TAKEN: 0.7,

  // attack timing (ms)
  LIGHT_STARTUP: 60,
  LIGHT_ACTIVE: 90,
  LIGHT_RECOVERY: 140,
  HEAVY_STARTUP: 130,
  HEAVY_ACTIVE: 120,
  HEAVY_RECOVERY: 300,

  // knockback (px/frame-ish horizontal velocity)
  KB_LIGHT: 120,
  KB_HEAVY: 320,
  KB_SUPER: 480,

  HIT_FLASH_MS: 100,

  // --- Mortal-Kombat-style mechanics ---
  DAMAGE_SCALE: 0.6,        // global damage multiplier — lower = longer fights
  CHIP_DAMAGE: 0.08,        // fraction of damage that still lands on block
  GETUP_MS: 650,            // time on the ground after a knockdown
  GETUP_INVULN_MS: 350,     // invulnerable window while rising
  JUGGLE_DECAY: 0.16,       // each extra juggle hit loses this much launch + damage
  JUGGLE_MIN: 0.45,         // floor for the decay multiplier
  MOTION_WINDOW: 360,       // ms allowed between motion-input directions
  COMBO_SHOW_MS: 900,       // how long the hit-counter lingers after the last hit
  DOUBLE_TAP_MS: 260,       // 2nd PUNCH within this window of the 1st → fast light jab
  PUNCH_BUFFER_MS: 200,     // buffer a PUNCH press so it survives the prior move's recovery

  // hitstop: freeze frames on impact so hits read with weight (at 60fps)
  HITSTOP_LIGHT: 6,
  HITSTOP_HEAVY: 10,
  HITSTOP_SUPER: 14,
};

// Mortal-Kombat moveset. Keyed `<stance>_<button>`; button = lp/hp/lk/hk.
// level: how it must be blocked — 'high' (stand-block), 'low' (crouch-block),
//        'overhead' (stand-block only). launch → starts a juggle; knockdown →
//        floors them; reach is in body-relative px (scaled at runtime).
export const MOVES = {
  // ---- standing ---- (snappy startup/recovery + long reach so strikes feel like they extend)
  stand_lp: { name: 'Jab',        anim: 'jab',  type: 'light', dmg: 4,  startup: 34, active: 70,  recovery: 80,  kb: 90,  vy: 0,    reach: 86,  hh: 0.34, ho: 0.16, level: 'high', lunge: 30 },
  stand_hp: { name: 'Straight',   anim: 'jab',  type: 'heavy', dmg: 8,  startup: 60, active: 80,  recovery: 150, kb: 180, vy: -120, reach: 100, hh: 0.34, ho: 0.16, level: 'high', lunge: 48 },
  stand_lk: { name: 'Low Kick',   anim: 'kick', type: 'light', dmg: 6,  startup: 46, active: 80,  recovery: 105, kb: 130, vy: 0,    reach: 108, hh: 0.30, ho: 0.55, level: 'low',  lunge: 40 },
  stand_hk: { name: 'Roundhouse', anim: 'kick', type: 'heavy', dmg: 11, startup: 80, active: 100, recovery: 185, kb: 320, vy: -180, reach: 126, hh: 0.34, ho: 0.20, level: 'high', lunge: 56 },
  // ---- crouching ----
  crouch_lp: { name: 'Crouch Jab', anim: 'jab',  type: 'light', dmg: 3, startup: 32, active: 70,  recovery: 78,  kb: 70,  vy: 0,    reach: 80,  hh: 0.30, ho: 0.50, level: 'high', crouch: true, lunge: 24 },
  crouch_hp: { name: 'UPPERCUT',   anim: 'uppercut', type: 'heavy', dmg: 12, startup: 60, active: 120, recovery: 240, kb: 110, vy: -620, reach: 82, hh: 0.55, ho: 0.10, level: 'high', crouch: true, launch: true, lunge: 20 },
  crouch_lk: { name: 'Low Poke',   anim: 'kick', type: 'light', dmg: 4, startup: 34, active: 80,  recovery: 86,  kb: 80,  vy: 0,    reach: 88,  hh: 0.24, ho: 0.66, level: 'low',  crouch: true, lunge: 30 },
  crouch_hk: { name: 'SWEEP',      anim: 'sweep', type: 'heavy', dmg: 9, startup: 64, active: 100, recovery: 215, kb: 240, vy: 0,    reach: 124, hh: 0.22, ho: 0.70, level: 'low',  crouch: true, knockdown: true, lunge: 40 },
  // ---- airborne (overhead) ----
  air_p: { name: 'Jump Punch', anim: 'jab',  type: 'heavy', dmg: 6, startup: 34, active: 220, recovery: 45, kb: 150, vy: 0, reach: 90,  hh: 0.40, ho: 0.30, level: 'overhead', air: true },
  air_k: { name: 'Jump Kick',  anim: 'kick', type: 'heavy', dmg: 8, startup: 34, active: 240, recovery: 45, kb: 190, vy: 0, reach: 108, hh: 0.40, ho: 0.30, level: 'overhead', air: true },
};

// Scene keys, kept central to avoid typos.
export const SCENES = {
  BOOT: 'BootScene',
  TITLE: 'TitleScene',
  SELECT: 'CharacterSelectScene',
  FIGHT: 'FightScene',
  WIN: 'WinScene',
};
