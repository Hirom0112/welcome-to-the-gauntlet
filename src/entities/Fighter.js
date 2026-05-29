import Phaser from 'phaser';
import { COMBAT, MOVES, GROUND_Y, GAME_HEIGHT } from '../config/constants.js';
import { playSound, playSqueak } from '../config/audio.js';

// Base fighter: physics body, state machine, basic attacks, block, hit
// reactions, meter, KO. Character-specific moves live in subclasses
// (JonFighter / JevicFighter) via the overridable hooks:
//   doSpecial()  — cooldown move
//   doTaunt()    — meter-building flex
//   doSuper()    — super (fired when meter is full)
//
// Rendered as a placeholder colored box (texture `fighter_<key>`). Swapping in
// a real sprite sheet = change the texture key + add animations; combat logic
// below is unchanged.
export default class Fighter {
  constructor(scene, x, charConfig, controls, facing) {
    this.scene = scene;
    this.cfg = charConfig;
    // per-character combat modifiers (speed/reach/damage/armor); see characters.js
    this.combat = charConfig.combat || {};
    this.armorUntil = 0; // scene-time through which a heavy attack has super armor
    this.controls = controls; // Key objects: left,right,up,down,light,heavy,super,special,taunt
    this.facing = facing; // 1 = facing right, -1 = facing left

    this.hp = COMBAT.MAX_HP;
    this.meter = 0;
    this.alive = true;

    // state: 'idle' | 'attacking' | 'hitstun' | 'juggle' | 'knockdown' | 'super' | 'ko'
    this.state = 'idle';
    this.blocking = false;
    this.crouchBlocking = false;
    this.swingId = 0; // increments each attack so a swing hits only once
    this.activeAttack = null; // { move, swingId }
    this.damageMultiplier = 1;

    // MK extras: motion-input history, juggle/combo bookkeeping
    this.dirHistory = []; // [{dir, t}] recent directional taps for QCF detection
    this.lastDir = 'neutral';
    this.combo = 0; // hits landed in the current string (attacker side)
    this.invulnUntil = 0; // scene-time; get-up i-frames

    this.stepAccum = 0; // distance walked since last squeak
    this.cooldowns = { special: 0, taunt: 0 }; // scene-time (ms) when next usable

    // Three render tiers, in priority order:
    //   1. Animated PixelLab sheet (`<key>_anim` texture + `<key>_animdef` JSON) —
    //      real frame animation. Enabled per character once the assets exist.
    //   2. Static `spriteSheet` image — single hand-made pose (procedural swing).
    //   3. Generated placeholder colored box.
    const key = charConfig.key;
    const animKey = `${key}_anim`;
    this.animated = !!charConfig.animated && scene.textures.exists(animKey) && !!scene.cache.json.get(`${key}_animdef`);
    const texKey = this.animated ? animKey : charConfig.spriteSheet || `fighter_${key}`;

    const sprite = scene.physics.add.sprite(x, GROUND_Y, texKey);
    sprite.setCollideWorldBounds(true);
    sprite.setBounce(0);
    sprite.setDepth(10);
    this.sprite = sprite;

    // Dark contour so the fighter pops off the busy lava arena. preFX Glow hugs
    // the visible pixels of the current frame, so it tracks every animation pose.
    // (WebGL only; guarded so the canvas fallback / headless still runs.)
    if (sprite.preFX) {
      sprite.preFX.addGlow(0x05060a, 4, 0, false, 0.1, 8);
    }

    if (this.animated) {
      // Data-driven from the manifest the slicer wrote.
      const m = (this.manifest = scene.cache.json.get(`${key}_animdef`));
      this.animPrefix = key; // anim keys are `<prefix>_<name>`; swappable for skins
      this.animTexKey = animKey;
      this.buildAnims(animKey, m, key);
      const cell = m.cell;
      // origin so the character's feet (footY in the cell) land on GROUND_Y
      sprite.setOrigin(0.5, m.footY / cell);
      // scale the character to ~50% of the viewport height (2D-fighter framing)
      const base = (GAME_HEIGHT * 0.5) / m.charH;
      this.baseScaleX = this.baseScaleY = base;
      sprite.setScale(base, base);
      // body box sized to the character content (texture px, pre-scale), foot-aligned
      const bw = Math.round(m.charW * 0.62);
      const bh = Math.round(m.charH * 0.96);
      sprite.body.setSize(bw, bh);
      sprite.body.setOffset((sprite.width - bw) / 2, m.footY - bh);
      this.setAnim('idle');
    } else {
      sprite.setOrigin(0.5, 1); // bottom-center: feet sit on the floor line
      // Keep the tuned 70×176 body regardless of frame size: center it
      // horizontally and foot-align it. For the old 90×180 box this yields the
      // original (10, 4) offset exactly, so hitboxes are unchanged.
      const BODY_W = 70;
      const BODY_H = 176;
      sprite.body.setSize(BODY_W, BODY_H);
      sprite.body.setOffset((sprite.width - BODY_W) / 2, sprite.height - BODY_H);
      // Frame real-art fighters at ~48% of the viewport height (2D-fighter feel).
      const base = charConfig.spriteSheet ? (GAME_HEIGHT * 0.48) / sprite.height : 1;
      this.baseScaleX = base;
      this.baseScaleY = base;
      sprite.setScale(base, base);
    }

    // name label that follows the fighter. Hidden by default now that the HUD
    // shows names above the health bars (kept as an object so the rest of the
    // code that positions/fades it still works).
    this.label = scene.add
      .text(x, sprite.y - 190, charConfig.name.toUpperCase(), {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '18px',
        color: '#ffffff',
        stroke: '#000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);

    // signature item marker (e.g. Jon's hair, Jevic's whistle) — drawn over
    // the placeholder box, auto-disabled once a real sprite sheet is set.
    if (!charConfig.spriteSheet) this.buildSignature();
  }

  // Subclasses draw their signature placeholder detail (hair, whistle, …).
  buildSignature() {}

  // ===== animation (real PixelLab sheets) =====
  // Build one Phaser animation per manifest entry, keyed `<prefix>_<name>`.
  // `prefix` defaults to the character key but differs for swappable skins
  // (e.g. the HIGH-T buff form uses prefix 'jonhight').
  buildAnims(animKey, m, prefix = this.cfg.key) {
    const scene = this.scene;
    for (const [name, a] of Object.entries(m.anims)) {
      const key = `${prefix}_${name}`;
      if (scene.anims.exists(key)) continue;
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(animKey, { start: a.start, end: a.start + a.count - 1 }),
        frameRate: a.fps || 10,
        repeat: a.loop ? -1 : 0,
      });
    }
    // when a one-shot (locked) anim finishes, release the lock so movement anims
    // resume. Bind once even if buildAnims runs again for a swapped skin.
    if (!this._animCompleteBound) {
      this._animCompleteBound = true;
      this.sprite.on('animationcomplete', (anim) => {
        if (this.animLockKey && anim.key === this.animLockKey) {
          this.animLockKey = null;
          this.currentAnim = null; // force a refresh on next setAnim
        }
      });
    }
  }

  // Play an animation by short name (idle/walk/jab/...). `lock` keeps a one-shot
  // from being overridden by movement until it completes.
  setAnim(name, lock = false) {
    if (!this.animated) return;
    if (this.buffTexture) return; // a swapped static texture (e.g. HIGH-T) owns the sprite
    if (this.animLockKey) return; // a one-shot is owning the sprite right now
    const def = this.manifest.anims[name];
    if (!def) return;
    if (this.currentAnim === name) return;
    this.currentAnim = name;
    const key = `${this.animPrefix || this.cfg.key}_${name}`;
    this.sprite.play(key, true);
    if (lock && !def.loop) this.animLockKey = key;
  }

  // Hot-swap the whole animated "skin" (texture sheet + manifest + anim prefix)
  // at runtime — used by Jon's HIGH-T super to become the buff form yet still
  // walk/punch/etc. `scaleMul` scales the framed size (buff = bigger). Returns
  // false if the skin's assets aren't loaded (caller falls back).
  swapSkin(skinKey, scaleMul = 1) {
    const animKey = `${skinKey}_anim`;
    const m = this.scene.cache.json.get(`${skinKey}_animdef`);
    if (!this.scene.textures.exists(animKey) || !m) return false;
    this.buildAnims(animKey, m, skinKey);
    this.manifest = m;
    this.animPrefix = skinKey;
    this.animTexKey = animKey;
    this.buffTexture = false;
    this.sprite.setTexture(animKey);
    const cell = m.cell;
    this.sprite.setOrigin(0.5, m.footY / cell);
    const base = ((GAME_HEIGHT * 0.5) / m.charH) * scaleMul;
    this.baseScaleX = this.baseScaleY = base;
    this.sprite.setScale(base, base);
    // resize the tight body box to the new char content (scales with the sprite)
    const bw = Math.round(m.charW * 0.62), bh = Math.round(m.charH * 0.96);
    this.sprite.body.setSize(bw, bh);
    this.sprite.body.setOffset((this.sprite.width - bw) / 2, m.footY - bh);
    this.currentAnim = null;
    this.animLockKey = null;
    this.setAnim('idle');
    return true;
  }

  // Choose the right looping/idle animation from current movement state.
  updateAnimState() {
    if (!this.animated || this.animLockKey || this.buffTexture) return;
    if (this.state === 'ko') { this.setAnim('ko'); return; }
    if (this.state === 'knockdown' || this.state === 'getup') { this.setAnim('hit'); return; }
    if (this.state === 'hitstun' || this.state === 'juggle') { this.setAnim('hit'); return; }
    if (this.blocking && !this.crouchBlocking) { this.setAnim('block'); return; } // no-op until packed
    if (!this.onGround) { this.setAnim('jump'); return; }
    if (this.crouching) { this.setAnim('crouch'); return; }
    if (Math.abs(this.sprite.body.velocity.x) > 10) this.setAnim('walk');
    else this.setAnim('idle');
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }
  get onGround() {
    return this.sprite.body.blocked.down || this.sprite.body.touching.down;
  }
  get locked() {
    // movement/attack input ignored in these states
    return (
      this.state === 'attacking' ||
      this.state === 'hitstun' ||
      this.state === 'juggle' ||
      this.state === 'knockdown' ||
      this.state === 'getup' ||
      this.state === 'ko'
    );
  }

  bounds() {
    // Tight hurtbox = the physics body's world AABB (sized to the character
    // content in the constructor), NOT sprite.getBounds() — that returns the
    // full padded animation cell (~384px), which made attacks connect from far.
    const b = this.sprite.body;
    return new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
  }

  faceTowards(otherX) {
    if (this.state === 'attacking' || this.state === 'super') return;
    this.facing = otherX >= this.x ? 1 : -1;
    this.sprite.setFlipX(this.facing === -1);
  }

  // Visual followers (label + any signature overlay). Runs every frame even
  // during the super cinematic, when full update() is skipped by the scene.
  followVisuals() {
    this.label.setPosition(this.x, this.sprite.y - this.sprite.displayHeight - 14);
    this.updateSignature();
  }

  // Subclasses position their signature overlay each frame.
  updateSignature() {}

  update(delta = 16) {
    if (!this.alive) return;
    this.followVisuals();

    const c = this.controls;
    const speed = this.cfg.stats.speed * (this.speedMul || 1);

    // Buffer the human PUNCH button so a quick second tap isn't eaten by the first
    // punch's recovery lock — it fires (as a fast light jab) the instant control
    // returns. Stamped here, BEFORE the locked-state early-return below.
    if (c.punch && Phaser.Input.Keyboard.JustDown(c.punch)) this._punchBufferedAt = this.scene.time.now;

    this.blocking = false;
    this.crouchBlocking = false;

    if (this.locked || this.state === 'super') {
      // an air attack ends the instant the fighter touches down
      if (this.state === 'attacking' && this.airAttacking && this.onGround) {
        this.state = 'idle';
        this.airAttacking = false;
        this.activeAttack = null;
      }
      // a juggled fighter crashes down into a knockdown when they land
      if (this.state === 'juggle' && this.onGround) this.enterKnockdown();
      // no voluntary movement; let physics/knockback play out
      if (this.onGround && this.state !== 'super' && this.state !== 'knockdown') {
        this.sprite.setVelocityX(this.sprite.body.velocity.x * 0.85);
      }
      this.updateAnimState(); // keep KO/hitstun/knockdown frames playing
      return;
    }

    // --- stance: block (dedicated button, MK-style) / crouch / stand ---
    // bottom-origin sprite: scaling Y squashes downward, feet stay planted.
    this.crouching = false;
    const wantBlock = c.block && c.block.isDown && this.onGround;
    if (wantBlock) {
      // BLOCK: stationary guard. Hold DOWN as well = crouch-block (stops lows).
      this.blocking = true;
      this.sprite.setVelocityX(0);
      if (c.down.isDown) {
        this.crouching = true;
        this.crouchBlocking = true;
        if (!this.animated || !this.manifest.anims.crouch) this.sprite.setScale(this.baseScaleX, this.baseScaleY * 0.65);
      } else if (!this.animated || !this.manifest.anims.crouch) {
        this.sprite.setScale(this.baseScaleX, this.baseScaleY);
      }
      this.sprite.setTint(0x7fb6ff); // visible guard glow
    } else if (c.down.isDown && this.onGround) {
      // CROUCH (no block)
      this.crouching = true;
      this.sprite.setVelocityX(0);
      if (!this.animated || !this.manifest.anims.crouch) this.sprite.setScale(this.baseScaleX, this.baseScaleY * 0.65);
      this.clearGuardTint();
    } else {
      this.clearGuardTint();
      if (!this.animated || !this.manifest.anims.crouch) this.sprite.setScale(this.baseScaleX, this.baseScaleY);

      // --- horizontal movement ---
      let moving = false;
      if (c.left.isDown) {
        this.sprite.setVelocityX(-speed);
        moving = true;
      } else if (c.right.isDown) {
        this.sprite.setVelocityX(speed);
        moving = true;
      } else {
        this.sprite.setVelocityX(0);
      }

      // --- squeaky shoes: a squeak per step while walking on the ground ---
      if (moving && this.onGround && this.cfg.squeaks) {
        this.stepAccum += Math.abs(this.sprite.body.velocity.x) * (delta / 1000);
        if (this.stepAccum >= 52) {
          this.stepAccum = 0;
          playSqueak();
          this.stepPuff();
        }
      } else if (!moving) {
        this.stepAccum = 999; // squeak immediately on the next step
      }

      // --- jump ---
      if (c.up.isDown && this.onGround) {
        this.sprite.setVelocityY(-this.cfg.stats.jumpPower);
        if (this.cfg.squeaks) playSqueak(0.16);
        playSound('jump');
      }
    }

    // --- attacks (5-button MK scheme) + motion specials ---
    // LP / HP / LK / HK each pick a move from the current stance (stand / crouch
    // / air). A quarter-circle-forward (↓ then toward foe) + attack fires the
    // SPECIAL — or the SUPER if it's a kick and the meter is full.
    // Two buttons: PUNCH + KICK (each maps to a real animation). Stance picks the
    // move: standing punch/kick, crouch → uppercut/sweep, airborne → air attack.
    // (Accepts the bot AI's lp/hp/lk/hk keys too, so its synthetic input still works.)
    const JD = (k) => !!k && Phaser.Input.Keyboard.JustDown(k);
    const now = this.scene.time.now;
    const stance = !this.onGround ? 'air' : this.crouching ? 'crouch' : 'stand';

    // THROW: press PUNCH + KICK together (standing). Beats block + closes the
    // turtle out; whiffs (brief recovery) if no one's in grab range.
    const bothDown = !!(c.punch && c.kick && c.punch.isDown && c.kick.isDown);
    const grabFresh = bothDown && !this._bothDownPrev;
    this._bothDownPrev = bothDown;
    if (grabFresh && stance === 'stand') {
      this._punchBufferedAt = 0; // don't also throw a punch this frame
      this.tryThrow();
      this.updateAnimState();
      return;
    }

    // human PUNCH: consume a recently-buffered press (survives recovery lock)
    const punchBtn = this._punchBufferedAt && now - this._punchBufferedAt <= COMBAT.PUNCH_BUFFER_MS;
    const punchLight = JD(c.lp); // bot's explicit light input
    const punchHeavy = JD(c.hp); // bot's explicit heavy input
    const dkick = JD(c.kick) || JD(c.lk) || JD(c.hk);
    if (punchBtn || punchLight || punchHeavy) {
      const bufferedAt = this._punchBufferedAt;
      if (punchBtn) this._punchBufferedAt = 0; // consume the buffered human press
      let mv;
      if (stance === 'air') mv = 'air_p';
      else if (stance === 'crouch') mv = 'crouch_hp';
      else if (punchLight) mv = 'stand_lp';
      else if (punchHeavy) mv = 'stand_hp';
      else {
        // human PUNCH: a press within the double-tap window of the LAST punch chains
        // into a fast light jab; an isolated press is the normal straight.
        const chain = this._lastPunchFireAt && bufferedAt - this._lastPunchFireAt < COMBAT.DOUBLE_TAP_MS;
        this._lastPunchFireAt = now;
        mv = chain ? 'stand_lp' : 'stand_hp';
      }
      this.startMove(mv);
    } else if (dkick) {
      this.startMove(stance === 'air' ? 'air_k' : stance === 'crouch' ? 'crouch_hk' : 'stand_hk');
    }

    // Special key (one press, no motions): fires the SUPER when the meter is full,
    // otherwise the character special (Jon's hamsters / Jevic's squad).
    // The bot AI drives a separate synthetic `super` key.
    if (c.special && Phaser.Input.Keyboard.JustDown(c.special)) {
      if (this.meterFull) this.trySuper();
      else this.trySpecial();
    }
    if (c.super && Phaser.Input.Keyboard.JustDown(c.super)) this.trySuper();

    // pick idle/walk/jump/crouch frames from the resulting movement state
    this.updateAnimState();
  }

  clearGuardTint() {
    if (this.blocking || this.state === 'hitstun') return;
    // only clear the cyan guard glow — never stomp the white hit flash
    if (this.sprite.tintTopLeft === 0x7fb6ff) this.sprite.clearTint();
  }

  // --- motion inputs (quarter-circle-forward) ---------------------------------
  // Track distinct directional taps so we can recognise ↓ → (toward foe).
  recordDir() {
    const c = this.controls;
    let dir = 'neutral';
    if (c.down.isDown) dir = 'down';
    else if ((this.facing === 1 && c.right.isDown) || (this.facing === -1 && c.left.isDown)) dir = 'forward';
    else if ((this.facing === 1 && c.left.isDown) || (this.facing === -1 && c.right.isDown)) dir = 'back';
    else if (c.up.isDown) dir = 'up';
    const now = this.scene.time.now;
    if (dir !== 'neutral' && dir !== this.lastDir) this.dirHistory.push({ dir, t: now });
    this.lastDir = dir;
    // keep it short
    while (this.dirHistory.length > 6) this.dirHistory.shift();
  }

  hasMotion() {
    const h = this.dirHistory;
    if (h.length < 2) return false;
    const a = h[h.length - 2];
    const b = h[h.length - 1];
    const now = this.scene.time.now;
    return (
      a.dir === 'down' &&
      b.dir === 'forward' &&
      b.t - a.t <= COMBAT.MOTION_WINDOW &&
      now - b.t <= COMBAT.MOTION_WINDOW
    );
  }

  // small dust puff at the feet on each squeaky step
  stepPuff() {
    const puff = this.scene.add
      .ellipse(this.x - this.facing * 18, this.sprite.y - 4, 16, 8, 0xffffff, 0.5)
      .setDepth(9);
    this.scene.tweens.add({
      targets: puff,
      alpha: 0,
      scaleX: 1.8,
      y: puff.y - 6,
      duration: 220,
      onComplete: () => puff.destroy(),
    });
  }

  // Fire a specific MK move by key (e.g. 'crouch_hk' = sweep, 'crouch_hp' =
  // uppercut). Reads timing/damage/level/launch from the MOVES table.
  startMove(moveKey) {
    const move = MOVES[moveKey];
    if (!move || this.locked || this.state === 'super') return;
    if (move.air && this.onGround) return; // air move needs to be airborne
    if (!move.air && !this.onGround) return; // ground move needs the floor

    this.attackCrouched = !!move.crouch; // lower hitbox + procedural crouch lean
    this.airAttacking = !!move.air;
    this.state = 'attacking';
    if (!move.air) this.sprite.setVelocityX(0); // grounded swings root in place
    playSound('whoosh', { volume: move.type === 'heavy' ? 0.9 : 0.6 });
    if (this.cfg.attackSound) playSound(this.cfg.attackSound);

    // per-character timing: Jon is snappy (lower muls), Jevic ponderous (higher).
    const startup = Math.round(move.startup * (this.combat.startupMul || 1));
    const active = move.active; // keep the active/hit window honest
    const recovery = Math.round(move.recovery * (this.combat.recoveryMul || 1));
    const isHeavy = move.type === 'heavy';
    // ARMORED characters (Jevic) get super armor through the commit of a heavy
    // attack: they power through light pokes instead of being interrupted.
    if (isHeavy && this.combat.armor) this.armorUntil = this.scene.time.now + startup + active * 0.5;

    // real frames if a dedicated anim exists, else procedural wind-up→thrust→recover.
    // Crouch attacks that fall back to the shared standing jab/kick must NOT use
    // it (that visibly stands them up) — they swing procedurally while staying low.
    const sharedStanding = move.anim === 'jab' || move.anim === 'kick';
    // buffTexture (HIGH-T static form) owns the sprite → can't play frame anims, so
    // fall through to the procedural lunge/lean swing instead.
    const useRealAnim = this.animated && !this.buffTexture && this.manifest.anims[move.anim] && !(move.crouch && sharedStanding);
    if (useRealAnim) {
      this.setAnim(move.anim, true);
      // real anims are planted, so drive a forward lunge ourselves → the strike
      // reads as fully extended + committed, and connects at its longer reach.
      if (!move.air && move.lunge) {
        const homeX = this.x;
        const f = this.facing;
        this.scene.tweens.killTweensOf(this.sprite);
        this.scene.tweens.add({
          targets: this.sprite,
          x: homeX + f * move.lunge * (this.baseScaleX / 1.7),
          duration: startup + active * 0.5,
          ease: 'Quad.out',
          yoyo: true,
          hold: active * 0.3,
        });
      }
    } else {
      this.animateSwing(isHeavy, startup, active, recovery);
    }

    const swingId = ++this.swingId;
    this.scene.time.delayedCall(startup, () => {
      if (this.state !== 'attacking') return;
      this.activeAttack = { move, type: move.type, damage: move.dmg, knockback: move.kb, swingId };
      this.flashAttack(move.type, move);
      this.scene.time.delayedCall(active, () => {
        if (this.activeAttack && this.activeAttack.swingId === swingId) this.activeAttack = null;
      });
    });

    // air moves stay "attacking" until they land (handled in update); ground
    // moves recover on a timer.
    if (!move.air) {
      this.scene.time.delayedCall(startup + active + recovery, () => {
        if (this.state === 'attacking') this.state = 'idle';
      });
    }
  }

  // Attempt a throw (Punch+Kick). Grabs through block at close range, flings the
  // foe across with a knockdown. Whiffs (brief recovery) if no one's in range.
  tryThrow() {
    if (this.locked || this.state === 'super' || !this.onGround) return false;
    this.state = 'attacking';
    playSound('whoosh', { volume: 0.85 });
    const now = this.scene.time.now;
    const foe = this.scene.otherFighter ? this.scene.otherFighter(this) : null;
    const reach = (this.bounds().width + (foe ? foe.bounds().width : 0)) / 2 + 48;
    const canGrab =
      foe && foe.alive && foe.onGround &&
      Math.abs(foe.x - this.x) <= reach &&
      foe.state !== 'knockdown' && foe.state !== 'getup' && foe.state !== 'super' &&
      now >= foe.invulnUntil;
    this.animateSwing(true, 80, 120, 200); // procedural grab lunge
    if (canGrab) foe.takeThrow(this);
    this.scene.time.delayedCall(canGrab ? 360 : 240, () => {
      if (this.state === 'attacking') this.state = 'idle';
    });
    return true;
  }

  // Receive a throw: damage + a long knockdown fling in the thrower's facing dir.
  takeThrow(by) {
    const dir = by.facing;
    const dmg = Math.max(1, Math.round(14 * (by.combat?.dmgMul || 1) * COMBAT.DAMAGE_SCALE));
    this.hp = Math.max(0, this.hp - dmg);
    this.addMeter(dmg * COMBAT.METER_GAIN_TAKEN);
    by.addMeter(14 * COMBAT.METER_GAIN_DEALT);
    this.lastAttacker = by;
    playSound('hit_heavy');
    this.hitFlash('heavy');
    this.scene.cameras.main.shake(220, 0.016);
    if (this.scene.freezeFor) this.scene.freezeFor(COMBAT.HITSTOP_HEAVY);
    const weight = (this.cfg.stats.weight || 1) / (this.combat.kbTakenMul || 1);
    this.sprite.setVelocity((dir * 460) / weight, -360 / weight);
    if (this.hp <= 0) {
      this.knockOut();
      return;
    }
    this.enterKnockdown();
  }

  // Back-compat shim for the bot AI (calls 'light' / 'heavy'). Maps to a
  // stance-appropriate MK move so bots get sweeps, uppercuts and air attacks too.
  startAttack(type) {
    const stance = !this.onGround ? 'air' : this.crouching ? 'crouch' : 'stand';
    if (type === 'heavy') this.startMove(stance === 'air' ? 'air_k' : `${stance}_hk`);
    else this.startMove(stance === 'air' ? 'air_p' : `${stance}_lp`);
  }

  // Procedural attack animation on the single-pose sprite: a quick coil, a
  // forward lunge + lean into the strike (rotate about the feet), then recover.
  // Reads as a punch (light) / kick (heavy) without dedicated attack frames.
  animateSwing(isHeavy, startup, active, recovery) {
    const sp = this.sprite;
    const f = this.facing;
    const bx = this.baseScaleX;
    const by = this.baseScaleY;
    const homeX = this.x;
    const lungeX = homeX + f * (isHeavy ? 30 : 18);
    const windAngle = -f * (isHeavy ? 7 : 4); // lean back to wind up
    const strikeAngle = f * (isHeavy ? 16 : 9); // snap forward into the hit
    const cy = this.attackCrouched ? by * 0.65 : by;

    // kill any leftover swing tweens so they don't fight this one
    this.scene.tweens.killTweensOf(sp);

    // wind-up
    this.scene.tweens.add({ targets: sp, angle: windAngle, scaleX: bx * 0.95, scaleY: cy, duration: Math.max(50, startup), ease: 'Quad.out' });
    // thrust into the strike
    this.scene.time.delayedCall(startup, () => {
      if (this.state !== 'attacking') return;
      this.scene.tweens.add({
        targets: sp,
        angle: strikeAngle,
        x: lungeX,
        scaleX: bx * (isHeavy ? 1.05 : 1.09),
        scaleY: cy,
        duration: Math.max(60, active * 0.6),
        ease: 'Quad.in',
      });
    });
    // recover to neutral (but if we got hit mid-swing, just drop the tilt and
    // let knockback take over rather than yanking us back to homeX)
    this.scene.time.delayedCall(startup + active, () => {
      if (this.state !== 'attacking') { sp.angle = 0; return; }
      this.scene.tweens.add({
        targets: sp,
        angle: 0,
        x: homeX,
        scaleX: bx,
        scaleY: cy,
        duration: Math.max(60, recovery),
        ease: 'Quad.out',
        onComplete: () => { sp.angle = 0; },
      });
    });
  }

  // Strike VFX at the active frame: a slash arc + impact sparks. Punch (light)
  // is a small high/white hit; kick (heavy) is a wider, lower, orange sweep.
  flashAttack(type, move) {
    const s = this.scene;
    const isHeavy = type === 'heavy';
    const body = this.sprite.body;
    const f = this.facing;
    // line the VFX up with the actual hitbox: body front edge + the move height
    const y = move ? body.y + body.height * (move.ho + move.hh * 0.5) : this.sprite.y - body.height * 0.5;
    const x = this.x + f * (body.width / 2 + (isHeavy ? 30 : 20));

    // slash arc — a stretched crescent thrown in the facing direction
    const slash = s.add
      .ellipse(x, y, isHeavy ? 64 : 44, isHeavy ? 30 : 18, isHeavy ? 0xffb24a : 0xffffff, 0.9)
      .setDepth(12)
      .setScale(0.35, 1)
      .setRotation(f > 0 ? -0.5 : 0.5);
    s.tweens.add({ targets: slash, scaleX: 1.7, alpha: 0, duration: 150, ease: 'Cubic.out', onComplete: () => slash.destroy() });

    // impact sparks at the contact tip
    const burst = s.add
      .particles(x + f * (isHeavy ? 28 : 18), y, 'dot', {
        lifespan: 230,
        speed: { min: 70, max: isHeavy ? 220 : 150 },
        angle: f > 0 ? { min: -45, max: 45 } : { min: 135, max: 225 },
        scale: { start: isHeavy ? 0.6 : 0.45, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: isHeavy ? [0xffd24a, 0xff7a1e] : [0xffffff, 0xffe9b0],
        quantity: isHeavy ? 10 : 6,
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(13);
    burst.explode(isHeavy ? 10 : 6);
    s.time.delayedCall(260, () => burst.destroy());
  }

  // Rect describing the current active hitbox, or null. Anchored to the tight
  // physics body (front edge + the move's reach), with per-move height/offset.
  getActiveHitbox() {
    if (!this.activeAttack) return null;
    const move = this.activeAttack.move;
    const body = this.sprite.body;
    const halfW = body.width / 2;
    const bodyTop = body.y;
    const bodyH = body.height;
    const reach = (move ? move.reach : 70) * (this.combat.reachMul || 1) * (this.baseScaleX / 1.7);
    const h = bodyH * (move ? move.hh : 0.34);
    const w = reach;
    const x = this.facing === 1 ? this.x + halfW : this.x - halfW - w;
    const top = bodyTop + bodyH * (move ? move.ho : 0.18);
    return new Phaser.Geom.Rectangle(x, top, w, h);
  }

  // --- meter ---
  addMeter(amount) {
    if (this.state === 'super') return;
    this.meter = Phaser.Math.Clamp(this.meter + amount, 0, COMBAT.MAX_METER);
  }
  get meterFull() {
    return this.meter >= COMBAT.MAX_METER;
  }

  // --- taking a hit ---
  // opts.launch = {x, y} overrides the default knockback (used by supers).
  takeHit(attacker, attack, opts = {}) {
    if (!this.alive) return;
    const now = this.scene.time.now;
    if (now < this.invulnUntil) return; // get-up invulnerability

    const move = attack.move; // undefined for projectiles / supers
    const level = move ? move.level : 'high';
    const airborneReel = !this.onGround && (this.state === 'hitstun' || this.state === 'juggle');

    // MK block: stance must match the attack's level to guard it.
    const blocked =
      this.blocking &&
      this.state !== 'super' &&
      (level === 'high' ||
        (level === 'low' && this.crouchBlocking) ||
        (level === 'overhead' && !this.crouchBlocking));

    // SUPER ARMOR (Jevic on his heavies): power through a non-super, non-launching
    // hit — take reduced chip-style damage but no hitstun/knockback, and keep swinging.
    // armor only powers through LIGHT pokes — heavies, uppercuts, sweeps and
    // supers still stagger the armored fighter (keeps it fair, esp. bot-vs-bot).
    const armored = !blocked && now < this.armorUntil && attack.type === 'light';
    if (armored) {
      const adm = Math.max(1, Math.round(attack.damage * (attacker.damageMultiplier || 1) * (attacker.combat?.dmgMul || 1) * COMBAT.DAMAGE_SCALE * 0.5));
      this.hp = Math.max(0, this.hp - adm);
      this.addMeter(adm * COMBAT.METER_GAIN_TAKEN);
      attacker.addMeter(attack.damage * COMBAT.METER_GAIN_DEALT);
      this.sprite.setTint(0x9fbaff); // steely armor flash
      this.scene.time.delayedCall(130, () => { if (!this.buffTexture && !this.blocking) this.sprite.clearTint(); });
      playSound('block');
      if (this.scene.freezeFor) this.scene.freezeFor(COMBAT.HITSTOP_LIGHT);
      if (this.hp <= 0) this.knockOut();
      return;
    }

    // damage (global scale for fight length; chip on block; scaled in a juggle)
    let dmg = attack.damage * (attacker.damageMultiplier || 1) * (attacker.combat?.dmgMul || 1) * COMBAT.DAMAGE_SCALE;
    let scale = 1;
    if (blocked) dmg *= COMBAT.CHIP_DAMAGE;
    else if (airborneReel) {
      scale = Math.max(COMBAT.JUGGLE_MIN, 1 - COMBAT.JUGGLE_DECAY * attacker.combo);
      dmg *= scale;
    }
    dmg = Math.max(1, Math.round(dmg));
    this.hp = Math.max(0, this.hp - dmg);

    // meter for both sides
    this.addMeter(dmg * COMBAT.METER_GAIN_TAKEN);
    attacker.addMeter(attack.damage * COMBAT.METER_GAIN_DEALT);

    // combo counter (attacker): grows while the defender is still reeling
    if (!blocked) {
      const reeling = this.state === 'hitstun' || this.state === 'juggle' || this.state === 'knockdown' || !this.onGround;
      attacker.combo = reeling ? attacker.combo + 1 : 1;
      this.lastAttacker = attacker;
      if (this.scene.showCombo) this.scene.showCombo(attacker);
    }

    // FX + sound
    if (blocked) {
      playSound('block');
      if (this.scene.blockSpark) this.scene.blockSpark(this);
    } else {
      this.hitFlash(attack.type);
      if (this.cfg.hitSound) playSound(this.cfg.hitSound);
      playSound(attack.type === 'light' ? 'hit_light' : attack.type === 'heavy' ? 'hit_heavy' : 'super');
    }

    // hitstop: brief whole-scene freeze on a connecting melee/super hit so the
    // impact reads with weight. Skip projectiles (racers/swarm) to avoid stutter.
    if (this.scene.freezeFor && (move || attack.type === 'super')) {
      const frames =
        attack.type === 'super' ? COMBAT.HITSTOP_SUPER : attack.type === 'heavy' ? COMBAT.HITSTOP_HEAVY : COMBAT.HITSTOP_LIGHT;
      this.scene.freezeFor(frames);
    }

    if (this.hp <= 0) {
      this.knockOut();
      return;
    }

    // effective weight folds in armor (kbTakenMul<1 = takes less knockback)
    const weight = (this.cfg.stats.weight || 1) / (this.combat.kbTakenMul || 1);
    const dir = this.x >= attacker.x ? 1 : -1;

    if (blocked) {
      // pushback only, stay responsive (no hitstun state)
      this.sprite.setVelocityX((dir * attack.knockback * 0.3) / weight);
      return;
    }
    if (opts.launch) {
      this.sprite.setVelocity(opts.launch.x / weight, opts.launch.y / weight);
      this.enterJuggle();
      return;
    }
    if (move && move.launch) {
      // uppercut — pop straight up into a juggle
      this.sprite.setVelocity((dir * 90) / weight, (move.vy * scale) / weight);
      this.enterJuggle();
      return;
    }
    if (move && move.knockdown) {
      this.sprite.setVelocity((dir * attack.knockback) / weight, -260);
      this.enterKnockdown();
      return;
    }
    // normal hit — keep them aloft if we're juggling
    this.sprite.setVelocityX((dir * attack.knockback) / weight);
    if (airborneReel) this.sprite.setVelocityY(-260 * scale);
    else if (attack.type !== 'light') this.sprite.setVelocityY(move ? move.vy || -180 : -180);
    this.enterHitstun(attack.type);
  }

  // --- reel / launch / knockdown state helpers ---
  _interruptForReel() {
    this.activeAttack = null;
    this.airAttacking = false;
    this.animLockKey = null;
    this.scene.tweens.killTweensOf(this.sprite); // drop any lunge/lean tween
    this.sprite.angle = 0;
    if (this.animated) { this.currentAnim = null; this.setAnim('hit', true); }
  }
  enterHitstun(type) {
    this.state = 'hitstun';
    this._interruptForReel();
    const stun = type === 'light' ? 140 : 260;
    this.scene.time.delayedCall(stun, () => {
      if (this.state === 'hitstun') this.recover();
    });
  }
  enterJuggle() {
    this.state = 'juggle';
    this._interruptForReel();
    // ends when they touch the ground (handled in update → enterKnockdown)
  }
  enterKnockdown() {
    this.state = 'knockdown';
    this._interruptForReel();
    this.scene.time.delayedCall(COMBAT.GETUP_MS, () => {
      if (this.state === 'knockdown') this.getUp();
    });
  }
  getUp() {
    this.state = 'getup';
    this.invulnUntil = this.scene.time.now + COMBAT.GETUP_INVULN_MS;
    if (this.lastAttacker) this.lastAttacker.combo = 0; // string is over
    this.scene.time.delayedCall(COMBAT.GETUP_INVULN_MS, () => {
      if (this.state === 'getup') this.state = 'idle';
    });
  }
  recover() {
    this.state = 'idle';
    if (this.lastAttacker) this.lastAttacker.combo = 0; // string dropped
  }

  hitFlash(type) {
    const ms = type === 'light' ? 80 : COMBAT.HIT_FLASH_MS;
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(ms, () => {
      if (this.alive && !this.blocking) this.sprite.clearTint();
    });
  }

  knockOut() {
    this.alive = false;
    this.state = 'ko';
    this.activeAttack = null;
    this.animLockKey = null;
    this.sprite.clearTint();
    this.sprite.setVelocity(this.facing * -150, -250);
    if (this.animated) {
      // real fall-back-death frames; no rotation tween needed
      this.currentAnim = null;
      this.setAnim('ko', true);
    } else {
      this.scene.tweens.add({
        targets: this.sprite,
        angle: this.facing * -80,
        duration: 600,
        ease: 'Quad.out',
      });
    }
    this.scene.tweens.add({ targets: this.label, alpha: 0.3, duration: 400 });
    this.onKnockOut();
  }

  // Subclass hook for KO flourishes (e.g. flopping hair).
  onKnockOut() {}

  // Reset to full health + neutral stance for the next round (best-of-3). Keeps
  // meter; reverts any active HIGH-T buff skin/scale.
  resetForRound(x, facing) {
    this.hp = COMBAT.MAX_HP;
    this.alive = true;
    this.state = 'idle';
    this.facing = facing;
    this.blocking = this.crouching = this.crouchBlocking = false;
    this.activeAttack = null;
    this.animLockKey = null;
    this.armorUntil = 0;
    this.combo = 0;
    this.invulnUntil = 0;
    this.damageMultiplier = 1;
    this.speedMul = 1;
    this._punchBufferedAt = 0;
    const sp = this.sprite;
    this.scene.tweens.killTweensOf(sp);
    sp.clearTint();
    sp.setAngle(0);
    if (this.superAura) { this.superAura.stop(); this.superAura = null; }
    // revert a buffed (HIGH-T) form
    if (this.buffTexture) {
      this.buffTexture = false;
      if (this._sbX) { this.baseScaleX = this._sbX; this.baseScaleY = this._sbY; }
      sp.setTexture(this.animated ? `${this.cfg.key}_anim` : this.cfg.spriteSheet || sp.texture.key);
    }
    if (this.animated && this.animPrefix && this.animPrefix !== this.cfg.key) {
      this.swapSkin(this.cfg.key, 1);
    } else {
      sp.setScale(this.baseScaleX, this.baseScaleY);
    }
    if (sp.body) { sp.body.moves = true; sp.body.allowGravity = true; sp.body.setVelocity(0, 0); }
    sp.setPosition(x, GROUND_Y);
    this.currentAnim = null;
    if (this.animated) this.setAnim('idle');
    if (this.signature) this.signature.setAlpha(1);
  }

  // ===== action entry points (generic; subclasses fill the doX hooks) =====
  trySpecial() {
    const cfg = this.cfg.special;
    if (!cfg || this.locked || this.state === 'super' || !this.onGround) return;
    const now = this.scene.time.now;
    if (now < this.cooldowns.special) {
      this.scene.flashCooldown(this, 'special');
      return;
    }
    this.cooldowns.special = now + cfg.cooldown;
    this.scene.showAnnounce(cfg.name + '!', 700);
    if (this.animated) this.setAnim('special', true);
    this.doSpecial();
  }

  tryTaunt() {
    const cfg = this.cfg.taunt;
    if (!cfg || this.locked || this.state === 'super' || !this.onGround) return;
    const now = this.scene.time.now;
    if (now < this.cooldowns.taunt) return;
    this.cooldowns.taunt = now + cfg.cooldown;
    this.addMeter(cfg.meterGain);
    if (this.animated && this.manifest.anims.taunt) {
      this.setAnim('taunt', true);
    } else {
      // generic little flex hop (scale relative to the fighter's base scale)
      this.scene.tweens.add({
        targets: this.sprite,
        scaleY: { from: this.baseScaleY, to: this.baseScaleY * 1.08 },
        duration: 120,
        yoyo: true,
      });
    }
    this.doTaunt();
  }

  trySuper() {
    if (!this.meterFull || this.locked || this.state === 'super') return;
    this.meter = 0;
    this.doSuper();
  }

  // ----- overridable per-character moves -----
  doSpecial() {}
  doTaunt() {}
  doSuper() {
    // generic fallback: brief flourish
    this.state = 'super';
    this.scene.cameras.main.shake(200, 0.01);
    this.scene.time.delayedCall(300, () => {
      if (this.state === 'super') this.state = 'idle';
    });
  }

  destroy() {
    this.sprite.destroy();
    this.label.destroy();
    if (this.signature) this.signature.destroy();
    if (this.superAura) this.superAura.destroy();
  }
}
