import Phaser from 'phaser';

// Drives a Fighter via a synthetic "controls" object (the same shape the
// keyboard produces): each action is { isDown, _justDown }. Held inputs use
// isDown; discrete presses set _justDown, which Phaser.Input.Keyboard.JustDown
// reads and clears — so the Fighter's existing input code works unchanged.
//
// think() must run BEFORE the controlled fighter's update() each frame.
export function makeBotControls() {
  const k = () => ({ isDown: false, _justDown: false });
  return {
    left: k(), right: k(), up: k(), down: k(),
    lp: k(), hp: k(), lk: k(), hk: k(), block: k(),
    super: k(), special: k(), taunt: k(),
  };
}

// reaction speed / aggression per difficulty. Shorter think = busier fighter.
const PRESETS = {
  easy: { minThink: 300, maxThink: 560, block: 0.25, aggression: 0.6 },
  medium: { minThink: 170, maxThink: 340, block: 0.4, aggression: 0.82 },
  hard: { minThink: 90, maxThink: 200, block: 0.45, aggression: 0.95 },
};

export default class BotController {
  constructor(scene, self, foe, controls, difficulty = 'medium') {
    this.scene = scene;
    this.self = self;
    this.foe = foe;
    this.c = controls;
    this.cfg = PRESETS[difficulty] || PRESETS.medium;
    this.mode = 'approach';
    this.nextDecision = 0;
    this.busyUntil = 0; // committed to an action; let it resolve
    this.combo = 0; // remaining queued hits in a string
  }

  tap(action) {
    this.c[action]._justDown = true;
  }

  // distance at which our attacks actually reach the foe. Derived from the tight
  // physics-body widths + a heavy move's reach (NOT the padded display width —
  // that's ~4x too big and made the bot swing from across the screen).
  attackRange() {
    const sw = this.self.sprite.body.width;
    const fw = this.foe.sprite.body.width;
    const reach = 90 * (this.self.baseScaleX / 1.7); // ≈ heavy-kick reach
    return sw / 2 + fw / 2 + reach + 24; // commit just inside max range
  }

  think(time) {
    const c = this.c;
    // release held inputs each frame; re-assert below
    c.left.isDown = c.right.isDown = c.up.isDown = c.down.isDown = c.block.isDown = false;

    const s = this.scene;
    if (!s.fightStarted || s.roundOver || s.cinematic) return;
    if (!this.self.alive || !this.foe.alive) return;
    if (this.self.locked) return; // mid-swing / hitstun — input ignored anyway

    const self = this.self;
    const foe = this.foe;
    const dx = foe.x - self.x;
    const dist = Math.abs(dx);
    const dir = dx >= 0 ? 1 : -1;
    const toward = dir === 1 ? c.right : c.left;
    const away = dir === 1 ? c.left : c.right;
    const atk = this.attackRange();
    const onGround = self.onGround;

    // ---- highest priority: unleash the SUPER on a full meter ----
    if (self.meterFull && onGround && time >= this.busyUntil) {
      // close the gap a touch first so attack-supers connect
      if (dist > atk + 60) { toward.isDown = true; return; }
      this.tap('super');
      this.busyUntil = time + 1100;
      this.combo = 0;
      return;
    }

    // ---- reactive block: foe is swinging in our face ----
    if (foe.state === 'attacking' && dist < atk + 40 && Math.random() < this.cfg.block) {
      c.block.isDown = true; // hold guard
      if (Math.random() < 0.5) c.down.isDown = true; // mix in crouch-block (stops lows)
      return;
    }

    // ---- anti-air: foe is above us and close -> rising UPPERCUT ----
    if (!foe.onGround && dist < atk + 30 && onGround && time >= this.busyUntil) {
      c.down.isDown = true;
      this.tap('hp'); // crouch HP = uppercut (launcher)
      this.busyUntil = time + 360;
      return;
    }

    // continue an attack string without re-thinking
    if (this.combo > 0 && dist <= atk && onGround && time >= this.busyUntil) {
      this.combo--;
      this.tap(Math.random() < 0.6 ? 'lp' : 'hk');
      this.busyUntil = time + 240;
      return;
    }

    if (time < this.busyUntil) return; // committed; let it play out

    // ---- pick a new intent periodically ----
    if (time >= this.nextDecision) {
      this.nextDecision = time + Phaser.Math.Between(this.cfg.minThink, this.cfg.maxThink);
      const r = Math.random();
      if (dist > atk) {
        // out of range: close in, sometimes hop in, or build meter when safe
        if (r < 0.14 && self.cfg.special && self.cooldowns.special <= time && dist < atk + 260) this.mode = 'special';
        else if (r < 0.30 && onGround && dist > atk + 140) this.mode = 'taunt'; // build meter from afar
        else if (r < 0.46 && onGround && dist < atk + 260) this.mode = 'hopin';
        else this.mode = 'approach';
      } else if (dist < atk * 0.55) {
        // crowding the foe: space out, or commit a quick poke
        this.mode = r < 0.5 ? 'retreat' : 'light';
      } else {
        // in the pocket: strings, heavies, lows, specials
        if (self.cfg.special && self.cooldowns.special <= time && r < 0.22) this.mode = 'special';
        else if (r < this.cfg.aggression * 0.42) this.mode = 'string';
        else if (r < this.cfg.aggression * 0.66) this.mode = 'heavy';
        else if (r < this.cfg.aggression * 0.82) this.mode = 'low';
        else if (r < this.cfg.aggression) this.mode = 'light';
        else this.mode = 'retreat';
      }
    }

    switch (this.mode) {
      case 'approach':
        if (dist > atk * 0.92) toward.isDown = true;
        break;
      case 'retreat':
        away.isDown = true;
        this.mode = 'approach';
        break;
      case 'hopin':
        toward.isDown = true;
        if (onGround) c.up.isDown = true; // hop toward; striking resumes on landing
        this.mode = 'approach';
        break;
      case 'light':
      case 'heavy':
        if (dist <= atk) {
          this.tap(this.mode === 'heavy' ? 'hk' : 'lp');
          this.busyUntil = time + (this.mode === 'heavy' ? 420 : 280);
          this.mode = 'approach';
        } else toward.isDown = true;
        break;
      case 'low': // crouching heavy = SWEEP (knockdown)
        if (dist <= atk) {
          c.down.isDown = true;
          this.tap('hk');
          this.busyUntil = time + 420;
          this.mode = 'approach';
        } else toward.isDown = true;
        break;
      case 'string': // a 2-3 hit combo
        if (dist <= atk) {
          this.tap('lp');
          this.combo = Phaser.Math.Between(1, 2);
          this.busyUntil = time + 240;
          this.mode = 'approach';
        } else toward.isDown = true;
        break;
      case 'special':
        if (dist <= atk + 260) {
          this.tap('special');
          this.busyUntil = time + 600;
        }
        this.mode = 'approach';
        break;
      case 'taunt':
        this.tap('taunt');
        this.busyUntil = time + 500;
        this.mode = 'approach';
        break;
      default:
        break;
    }
  }
}
