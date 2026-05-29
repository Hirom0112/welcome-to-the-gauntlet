import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y, SCENES, COMBAT } from '../config/constants.js';
import { characters } from '../config/characters.js';
import { playSound, playAnnouncer } from '../config/audio.js';
import { createFighter } from '../entities/createFighter.js';
import BotController, { makeBotControls } from '../entities/BotController.js';
import { getNetSession } from '../net/session.js';

export default class FightScene extends Phaser.Scene {
  constructor() {
    super(SCENES.FIGHT);
  }

  init(data) {
    this.p1Key = data.p1 || 'jon';
    this.p2Key = data.p2 || 'jevic';
    // Online 1v1 (host-authoritative): 'host' simulates both fighters and
    // broadcasts snapshots; 'guest' renders snapshots + sends its input. No bots.
    this.online = data.online ? data.seat || 'host' : null;
    this.net = this.online ? getNetSession() : null;
    if (this.net) {
      this.cpuP1 = false;
      this.cpuP2 = false;
    } else {
      this.cpuP1 = !!data.cpuP1; // spectate / bot-vs-bot: P1 is also computer-controlled
      this.cpuP2 = !!data.cpu || !!data.cpuP2; // single-player: P2 is computer-controlled
    }
    // bot-vs-bot demo runs the lively "hard" AI; player-vs-CPU stays medium
    this.botDifficulty = data.difficulty || (this.cpuP1 && this.cpuP2 ? 'hard' : 'medium');
    this._snapAccum = 0; // host snapshot throttle
  }

  create() {
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.buildArena();

    // invisible floor at GROUND_Y
    const floor = this.add.rectangle(
      GAME_WIDTH / 2,
      GROUND_Y + (GAME_HEIGHT - GROUND_Y) / 2,
      GAME_WIDTH,
      GAME_HEIGHT - GROUND_Y,
      0x000000,
      0
    );
    this.physics.add.existing(floor, true);
    this.floor = floor;

    this.swarm = []; // active swarm projectiles (hamsters + mini-Jevics)
    this.racers = []; // active hamster race cars (Jon's special + win celebration)
    this.coins = []; // active robux coins (cosmetic)
    this.cinematic = false; // true during the Alley-Oop Slam (locks input)

    // --- fighters ---
    // Online: host = p1 drives locally + p2 is fed by the remote peer's input;
    // guest = renders snapshots only (both fighters get inert controls) and
    // reads its own keyboard separately to ship to the host.
    const synthCtrl = () => ({ left: k(), right: k(), up: k(), down: k(), punch: k(), kick: k(), special: k(), block: k() });
    function k() { return { isDown: false, _justDown: false }; }

    let c1, c2;
    if (this.online === 'host') {
      c1 = this.makeControls('p1');
      c2 = (this.remoteCtrl = synthCtrl()); // fed each frame from the guest's input
    } else if (this.online === 'guest') {
      c1 = synthCtrl();
      c2 = synthCtrl();
      this.localCtrl = this.makeControls('p2'); // read locally, shipped to host
    } else {
      c1 = this.cpuP1 ? makeBotControls() : this.makeControls('p1');
      c2 = this.cpuP2 ? makeBotControls() : this.makeControls('p2');
    }
    this.f1 = createFighter(this, GAME_WIDTH * 0.32, characters[this.p1Key], c1, 1);
    this.f2 = createFighter(this, GAME_WIDTH * 0.68, characters[this.p2Key], c2, -1);
    this.fighters = [this.f1, this.f2];
    // bot1 drives P1 (spectate mode), bot drives P2 (vs-CPU / spectate). None online.
    this.bot1 = this.cpuP1 ? new BotController(this, this.f1, this.f2, c1, this.botDifficulty) : null;
    this.bot = this.cpuP2 ? new BotController(this, this.f2, this.f1, c2, this.botDifficulty) : null;

    this.physics.add.collider(this.f1.sprite, floor);
    this.physics.add.collider(this.f2.sprite, floor);
    // soft body collision so they can't fully overlap
    this.physics.add.collider(this.f1.sprite, this.f2.sprite);

    // guest renders host snapshots → freeze local physics so nothing self-moves.
    if (this.online === 'guest') {
      for (const f of this.fighters) { f.sprite.body.moves = false; f.sprite.body.setAllowGravity(false); }
    }
    if (this.net) this.setupNet();

    this.buildHUD();

    // --- round timer (counts down only once the fight actually starts) ---
    this.timeLeft = COMBAT.ROUND_TIME;
    this.roundOver = false;
    this.fightStarted = false;
    // best-of-3: first to 2 round wins takes the match
    this.roundNum = 1;
    this.roundsToWin = 2;
    this.wins = [0, 0]; // [f1, f2]
    this.matchOver = false;
    this.startX = [GAME_WIDTH * 0.32, GAME_WIDTH * 0.68];

    if (this.online === 'guest') {
      // Guest is render-only: the host owns the clock + round flow and feeds them
      // via snapshots/events. Skip the local timer and intro sequence.
      this.fightStarted = true;
    } else {
      this.timerEvent = this.time.addEvent({
        delay: 1000,
        loop: true,
        callback: () => {
          if (this.roundOver || !this.fightStarted) return;
          this.timeLeft--;
          this.timerText.setText(`${this.timeLeft}`);
          if (this.timeLeft <= 10) this.timerText.setColor('#ff5555');
          if (this.timeLeft <= 0) this.endByTime();
        },
      });
      // entry quotes -> ROUND 1 -> FIGHT!  (fighters are frozen until fightStarted)
      this.runIntro();
    }
    // Music is a single persistent bed owned by React (App.tsx) so it plays
    // continuously across select → fight → play-again. No per-scene track here.
  }

  // Animated lava-stage background (the looping GIF), scaled to cover the
  // arena, with the fighters layered on top and ambient embers drifting up.
  buildArena() {
    if (!this.anims.exists('lava_stage_loop')) {
      this.anims.create({
        key: 'lava_stage_loop',
        frames: this.anims.generateFrameNumbers('lava_stage', { start: 0, end: 7 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    const cover = Math.max(GAME_WIDTH / 800, GAME_HEIGHT / 336);
    this.add
      .sprite(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'lava_stage')
      .setScale(cover)
      .setDepth(-100)
      .play('lava_stage_loop');

    // rising embers for ambiance, above the background but behind the fighters
    this.add
      .particles(0, 0, 'dot', {
        x: { min: 0, max: GAME_WIDTH },
        y: GAME_HEIGHT + 10,
        lifespan: 4000,
        speedY: { min: -90, max: -40 },
        speedX: { min: -20, max: 20 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [0xff7a1e, 0xffb24a, 0xff4422],
        frequency: 120,
        blendMode: 'ADD',
      })
      .setDepth(-90);
  }

  // entry-quote sequence, then the round-start countdown. Any key skips it.
  runIntro() {
    this.introTimers = [];
    const at = (ms, fn) => this.introTimers.push(this.time.delayedCall(ms, fn));

    at(300, () => this.entryQuote(this.f1, this.f1.cfg.entryQuote));
    at(2100, () => this.entryQuote(this.f2, this.f2.cfg.entryQuote));
    at(4100, () => {
      this.showAnnounce('ROUND 1', 700);
      playAnnouncer('round_one');
    });
    at(5000, () => this.startFight());

    // skip the cinematic intro on any key / tap
    this.input.keyboard.once('keydown', () => this.skipIntro());
    this.input.once('pointerdown', () => this.skipIntro());
  }

  skipIntro() {
    if (this.fightStarted) return;
    this.introTimers.forEach((t) => t.remove());
    if (this.activeBubble) this.activeBubble.destroy();
    this.startFight();
  }

  startFight() {
    if (this.fightStarted) return;
    this.fightStarted = true;
    this.showAnnounce('FIGHT!', 700);
    playAnnouncer('fight');
    if (this.online === 'host' && this.net) this.net.send('event', { kind: 'vo', key: 'fight' });
  }

  makeControls() {
    // ONE shared, simple layout — online-only (no local 2-player), so each player
    // is on their own keyboard. Two attack buttons; stance gives the variety.
    //   Move/Jump/Duck : WASD  AND  Arrow keys
    //   J = PUNCH   K = KICK   (Duck+J = uppercut · Duck+K = sweep · Jump+J/K = air)
    //   L = SPECIAL (SUPER when meter full)   Space = BLOCK (hold)
    const K = Phaser.Input.Keyboard.KeyCodes;
    const kb = this.input.keyboard;
    const key = (code) => kb.addKey(code, false);
    const either = (a, b) => {
      const ka = key(a), kbb = key(b);
      return { get isDown() { return ka.isDown || kbb.isDown; } };
    };
    return {
      left: either(K.A, K.LEFT),
      right: either(K.D, K.RIGHT),
      up: either(K.W, K.UP),
      down: either(K.S, K.DOWN),
      punch: key(K.J),
      kick: key(K.K),
      special: key(K.L),
      block: key(K.SPACE),
    };
  }

  // -------------------------------------------------------------------------
  //  HUD: health bars, super meters, names, timer
  // -------------------------------------------------------------------------
  buildHUD() {
    // Clean side-mounted HUD: a medium health bar + power meter + special-cooldown
    // pip in each top corner, with tiny per-player control hints beneath. No frame.
    const margin = 30;
    const barW = Math.min(460, Math.round(GAME_WIDTH * 0.30));
    const barH = 26, meterH = 12, cdH = 6;
    const nameY = 20, barY = 46;
    const meterY = barY + barH + 5;
    const cdY = meterY + meterH + 5;
    const ctrlY = cdY + cdH + 9;
    const left = { x0: margin };
    const right = { x0: GAME_WIDTH - margin - barW };
    this.hudConf = { barW, barH, meterH, cdH, barY, meterY, cdY, left, right };

    // collected so the win celebration can fade the HUD out
    this.hudParts = [];
    this.hud = this.add.graphics().setDepth(50).setScrollFactor(0);
    this.hudParts.push(this.hud);

    // names above each bar (outer-aligned)
    const nameStyle = { fontFamily: 'Arial Black, sans-serif', fontSize: '20px', color: '#fff', stroke: '#000', strokeThickness: 4 };
    this.hudParts.push(this.add.text(left.x0, nameY, characters[this.p1Key].name.toUpperCase(), nameStyle).setOrigin(0, 0).setDepth(53).setScrollFactor(0));
    this.hudParts.push(this.add.text(right.x0 + barW, nameY, characters[this.p2Key].name.toUpperCase(), nameStyle).setOrigin(1, 0).setDepth(53).setScrollFactor(0));

    // tiny control hints next to each bar
    const ctrlStyle = { fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace', fontSize: '11px', color: '#d8c4b0', lineSpacing: 2 };
    const ctrl = 'WASD / arrows move    J = PUNCH    K = KICK    J+K = THROW\nDuck+J uppercut · Duck+K sweep · L special · Space block';
    this.hudParts.push(this.add.text(left.x0, ctrlY, ctrl, ctrlStyle).setOrigin(0, 0).setDepth(53).setScrollFactor(0));
    this.hudParts.push(this.add.text(right.x0 + barW, ctrlY, ctrl, { ...ctrlStyle, align: 'right' }).setOrigin(1, 0).setDepth(53).setScrollFactor(0));

    // simple round timer, top center
    this.timerText = this.add
      .text(GAME_WIDTH / 2, 18, `${COMBAT.ROUND_TIME}`, {
        fontFamily: 'Arial Black, sans-serif', fontSize: '46px', color: '#ffe24a',
        stroke: '#3a1400', strokeThickness: 7,
      })
      .setOrigin(0.5, 0).setDepth(53).setScrollFactor(0);
    this.hudParts.push(this.timerText);

    // announce text (ROUND 1 / FIGHT! / supers / KO)
    this.announceText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 60, '', {
        fontFamily: 'Arial Black, sans-serif', fontSize: '80px', color: '#ffffff',
        stroke: '#000', strokeThickness: 10, align: 'center',
      })
      .setOrigin(0.5).setDepth(60).setAlpha(0);

    this.updateHUD();
  }

  updateHUD() {
    const { barW, barH, meterH, cdH, barY, meterY, cdY, left, right } = this.hudConf;
    const g = this.hud;
    g.clear();

    const drawSide = (o, fighter, side) => {
      // ---- health bar (drains toward screen center) ----
      g.fillStyle(0x000000, 0.5);
      g.fillRect(o.x0 - 3, barY - 3, barW + 6, barH + 6);
      g.fillStyle(0x180c08, 0.95);
      g.fillRect(o.x0, barY, barW, barH);
      const hpFrac = Phaser.Math.Clamp(fighter.hp / COMBAT.MAX_HP, 0, 1);
      const col = hpFrac > 0.5 ? 0x46dd57 : hpFrac > 0.25 ? 0xffcc33 : 0xff4433;
      const fw = barW * hpFrac;
      g.fillStyle(col, 1);
      if (side === 'L') g.fillRect(o.x0, barY, fw, barH);
      else g.fillRect(o.x0 + barW - fw, barY, fw, barH);
      g.fillStyle(0xffffff, 0.14);
      g.fillRect(o.x0, barY, barW, barH * 0.4); // gloss
      g.lineStyle(2, 0xffe7c0, 0.5);
      g.strokeRect(o.x0, barY, barW, barH);

      // ---- power meter ----
      g.fillStyle(0x14141f, 1);
      g.fillRect(o.x0, meterY, barW, meterH);
      const mFrac = Phaser.Math.Clamp(fighter.meter / COMBAT.MAX_METER, 0, 1);
      g.fillStyle(fighter.meterFull ? 0xffe24a : 0x33aaff, 1);
      const mw = barW * mFrac;
      if (side === 'L') g.fillRect(o.x0, meterY, mw, meterH);
      else g.fillRect(o.x0 + barW - mw, meterY, mw, meterH);
      g.lineStyle(1.5, 0xffffff, 0.45);
      g.strokeRect(o.x0, meterY, barW, meterH);

      // ---- special-move cooldown pip ----
      const cfg = fighter.cfg.special;
      if (cfg) {
        const cdW = Math.round(barW * 0.5);
        const cx = side === 'L' ? o.x0 : o.x0 + barW - cdW;
        const remaining = fighter.cooldowns.special - this.time.now;
        const ready = remaining <= 0;
        const frac = ready ? 1 : Phaser.Math.Clamp(1 - remaining / cfg.cooldown, 0, 1);
        g.fillStyle(0x33301a, 1);
        g.fillRect(cx, cdY, cdW, cdH);
        g.fillStyle(ready ? 0x66ff88 : 0xc8965a, 1);
        const fwd = cdW * frac;
        if (side === 'L') g.fillRect(cx, cdY, fwd, cdH);
        else g.fillRect(cx + cdW - fwd, cdY, fwd, cdH);
      }
    };
    drawSide(left, this.f1, 'L');
    drawSide(right, this.f2, 'R');

    // round-win pips (best-of-3) at the inner end of each health bar
    const wins = this.wins || [0, 0];
    const rtw = this.roundsToWin || 2;
    const pipR = 7, pipGap = 21, pipY = barY - 15;
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < rtw; i++) {
        const cx = s === 0 ? left.x0 + barW - 13 - i * pipGap : right.x0 + 13 + i * pipGap;
        g.fillStyle(i < wins[s] ? 0xffe24a : 0x000000, i < wins[s] ? 1 : 0.45);
        g.fillCircle(cx, pipY, pipR);
        g.lineStyle(2, 0xffe7c0, 0.6);
        g.strokeCircle(cx, pipY, pipR);
      }
    }
  }

  // -------------------------------------------------------------------------
  //  Announcements (called by Fighter supers too)
  // -------------------------------------------------------------------------
  showAnnounce(text, holdMs = 600) {
    // mirror big call-outs (ROUND/FIGHT/WINS/supers) to the online guest
    if (this.online === 'host' && this.net) this.net.send('event', { kind: 'announce', text, holdMs });
    const t = this.announceText;
    t.setText(text);
    t.setScale(0.4);
    t.setAlpha(1);
    this.tweens.killTweensOf(t);
    this.tweens.add({ targets: t, scale: 1, duration: 250, ease: 'Back.out' });
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: holdMs,
      duration: 300,
    });
  }

  // Combo counter — pops on the attacker's side once a string reaches 2+ hits.
  showCombo(attacker) {
    if (!attacker || attacker.combo < 2) return;
    if (!this.comboText) {
      this.comboText = this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT * 0.26, '', {
          fontFamily: 'Arial Black, sans-serif',
          fontSize: '48px',
          color: '#ffd24a',
          stroke: '#5a1500',
          strokeThickness: 8,
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(60);
    }
    const side = attacker === this.f1 ? -1 : 1;
    this.comboText.setX(GAME_WIDTH / 2 + side * GAME_WIDTH * 0.2);
    this.comboText.setText(`${attacker.combo} HITS!`);
    this.comboText.setAlpha(1).setScale(0.5);
    this.tweens.killTweensOf(this.comboText);
    this.tweens.add({ targets: this.comboText, scale: 1, duration: 170, ease: 'Back.out' });
    this.tweens.add({ targets: this.comboText, alpha: 0, delay: COMBAT.COMBO_SHOW_MS, duration: 300 });
  }

  // Cyan guard spark when an attack is successfully blocked.
  blockSpark(fighter) {
    const b = fighter.sprite.body;
    const x = fighter.x + fighter.facing * b.width * 0.5;
    const y = b.y + b.height * 0.42;
    const ring = this.add.circle(x, y, 12, 0x9fd0ff, 0.65).setDepth(13);
    this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 220, ease: 'Cubic.out', onComplete: () => ring.destroy() });
    const burst = this.add
      .particles(x, y, 'dot', {
        lifespan: 200, speed: { min: 60, max: 160 }, scale: { start: 0.45, end: 0 },
        alpha: { start: 0.9, end: 0 }, tint: [0x9fd0ff, 0xffffff], quantity: 6,
        blendMode: 'ADD', emitting: false,
      })
      .setDepth(14);
    burst.explode(6);
    this.time.delayedCall(240, () => burst.destroy());
  }

  // -------------------------------------------------------------------------
  //  Helpers shared by character moves
  // -------------------------------------------------------------------------
  otherFighter(f) {
    return f === this.f1 ? this.f2 : this.f1;
  }

  dustBurst(x, y, n = 10) {
    const p = this.add
      .particles(x, y, 'dot', {
        lifespan: 500,
        speed: { min: 80, max: 220 },
        scale: { start: 0.7, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: [0x888888, 0xbbbbbb, 0x666666],
        emitting: false,
      })
      .setDepth(9);
    p.explode(n);
    this.time.delayedCall(800, () => p.destroy());
  }

  fireBurst(x, y, n = 30) {
    const p = this.add
      .particles(x, y, 'dot', {
        lifespan: 700,
        speed: { min: 120, max: 360 },
        scale: { start: 1, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xff2200, 0xff6a00, 0xffc24a],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(14);
    p.explode(n);
    this.time.delayedCall(900, () => p.destroy());
  }

  // -------------------------------------------------------------------------
  //  Swarm projectiles — shared by Jon's hamsters and Jevic's mini-team.
  // -------------------------------------------------------------------------
  spawnSwarmUnit(owner, { texture, x, y, vx, vy, gravity = true, bounce = 0, damage = 5, scale = 1, frame = undefined }) {
    if (this.roundOver) return null;
    const u = this.physics.add.image(x, y, texture, frame).setDepth(8);
    if (scale !== 1) u.setScale(scale);
    u.setFlipX(vx < 0);
    u.body.setAllowGravity(gravity);
    if (gravity) this.physics.add.collider(u, this.floor);
    u.setBounce(bounce);
    u.setVelocity(vx, vy);
    u.owner = owner;
    u.damage = damage;
    u.born = this.time.now;
    this.swarm.push(u);
    return u;
  }

  // Jon's "Release the Hamsters" — hamsters sitting up DRIVING RACE CARS that
  // tear across the stage. Bigger than the old stampede; the foe can jump them.
  releaseHamsters(owner) {
    playSound('squeak');
    playSound('whoosh', { volume: 0.5 });
    const dir = owner.facing;
    const baseX = owner.x; // freeze the launch point so all 3 space off the SAME spot
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 260, () => {
        this.spawnHamsterRacer({
          // trail each one further back (wider than a car) + lead car fastest →
          // they fan into a spaced convoy, never stacked on top of each other
          x: baseX + dir * (90 - i * 230),
          dir,
          speed: 360 + (2 - i) * 70,
          scale: 1.6,
          owner,
          damage: 9, // ~5 hp/hit after DAMAGE_SCALE; a 3-car convoy is a real threat
        });
      });
    }
  }

  // A hamster-in-a-race-car: container of (spinning wheels + body + hamster),
  // driven across the stage. `owner`+`damage` make it a projectile; omit for a
  // purely cosmetic celebration car. Tracked in this.racers, stepped each frame.
  spawnHamsterRacer({ x, y = GROUND_Y, dir = 1, speed = 430, scale = 1.6, owner = null, damage = 0, depth = 8 }) {
    if (this.roundOver && damage > 0) return null;
    const car = this.add.container(x, y).setDepth(depth);
    // Real PixelLab hamster-in-racecar sprite (faces right; flipped for dir<0).
    const body = this.add.image(0, 0, 'hamster_racer').setOrigin(0.5, 0.9);
    car.add([body]);
    car.setScale(scale * (dir < 0 ? -1 : 1), scale);
    // exhaust puff trail behind the car
    const trail = this.add.particles(0, 0, 'dot', {
      follow: car, followOffset: { x: -dir * 60 * scale, y: -10 },
      lifespan: 360, speed: { min: 10, max: 50 }, scale: { start: 0.5, end: 0 },
      alpha: { start: 0.6, end: 0 }, tint: [0x888888, 0xcccccc], frequency: 30, blendMode: 'NORMAL',
    }).setDepth(depth - 1);
    const racer = { car, ham: body, hamBase: 0, wheels: [], trail, vx: dir * speed, dir, scale, owner, damage, born: this.time.now };
    this.racers.push(racer);
    return racer;
  }

  updateRacers(delta) {
    const dt = delta / 1000;
    for (let i = this.racers.length - 1; i >= 0; i--) {
      const r = this.racers[i];
      r.car.x += r.vx * dt;
      // spin wheels + a little engine bounce
      const spin = (r.vx * dt) / 18;
      r.wheels.forEach((w) => (w.rotation += spin));
      r.car.y = GROUND_Y + Math.sin(this.time.now / 60 + i) * 2;
      // gentle bob as it drives (relative to the sprite's base offset)
      r.ham.y = (r.hamBase || 0) + Math.sin(this.time.now / 80 + i) * 2;

      const dead = !r.car.active || r.car.x < -160 || r.car.x > GAME_WIDTH + 160;
      if (dead) {
        r.trail.destroy();
        r.car.destroy(true);
        this.racers.splice(i, 1);
        continue;
      }
      // damage cars hit the opponent once, then drive on — with a clear impact
      // (white flash + sparks + hitstop) so the hit reads, like the mini-Jevic swarm.
      if (r.damage > 0 && r.owner) {
        const foe = this.otherFighter(r.owner);
        if (foe.alive && !r._hit && Phaser.Geom.Intersects.RectangleToRectangle(r.car.getBounds(), foe.bounds())) {
          r._hit = true;
          foe.takeHit(r.owner, { type: 'heavy', damage: r.damage, knockback: COMBAT.KB_HEAVY * 0.7 });
          // white impact pop on the opponent (matches the swarm's hit feedback)
          const fx = foe.x + r.dir * 10;
          const fy = foe.sprite.y - foe.sprite.displayHeight * 0.45;
          const flash = this.add.ellipse(fx, fy, 46, 34, 0xffffff, 0.85).setDepth(12);
          this.tweens.add({ targets: flash, alpha: 0, scaleX: 2.2, scaleY: 2.2, duration: 220, onComplete: () => flash.destroy() });
          this.dustBurst(r.car.x, GROUND_Y - 20, 8);
          this.freezeFor(COMBAT.HITSTOP_LIGHT);
        }
      }
    }
  }

  updateSwarm() {
    for (let i = this.swarm.length - 1; i >= 0; i--) {
      const u = this.swarm[i];
      // long lifetime so the mini-team runs all the way across (and off) the
      // screen — Jon can jump over them; off-screen check still cleans them up.
      const dead =
        !u.active || this.time.now - u.born > 9000 || u.x < -60 || u.x > GAME_WIDTH + 60;
      if (dead) {
        u.destroy();
        this.swarm.splice(i, 1);
        continue;
      }
      const target = this.otherFighter(u.owner);
      if (target.alive && Phaser.Geom.Intersects.RectangleToRectangle(u.getBounds(), target.bounds())) {
        target.takeHit(u.owner, { type: 'light', damage: u.damage, knockback: COMBAT.KB_LIGHT });
        const p = this.add.ellipse(u.x, u.y, 24, 16, 0xffffff, 0.6).setDepth(9);
        this.tweens.add({ targets: p, alpha: 0, scaleX: 2, duration: 200, onComplete: () => p.destroy() });
        u.destroy();
        this.swarm.splice(i, 1);
      }
    }
  }

  // Speech-bubble entry quote above a fighter (reusable for both characters).
  entryQuote(fighter, text) {
    if (!text) return;
    const x = fighter.x;
    const y = fighter.sprite.y - fighter.sprite.displayHeight - 56;
    const bubble = this.add.container(x, y).setDepth(62);

    const label = this.add
      .text(0, 0, text, {
        fontFamily: 'Trebuchet MS, sans-serif',
        fontSize: '24px',
        color: '#3a1500',
        align: 'center',
        fontStyle: 'bold',
        wordWrap: { width: 360 },
      })
      .setOrigin(0.5);

    const w = label.width + 36;
    const h = label.height + 28;
    const g = this.add.graphics();
    g.fillStyle(0xfff6e0, 0.97);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.lineStyle(4, 0x5a1500, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.fillStyle(0xfff6e0, 0.97);
    g.fillTriangle(-14, h / 2 - 2, 14, h / 2 - 2, 0, h / 2 + 18);

    bubble.add([g, label]);
    bubble.setScale(0.2).setAlpha(0);
    this.activeBubble = bubble;

    this.tweens.add({ targets: bubble, scale: 1, alpha: 1, duration: 220, ease: 'Back.out' });
    this.tweens.add({
      targets: fighter.sprite,
      scaleX: fighter.baseScaleX * 1.05,
      duration: 200,
      yoyo: true,
    });
    this.tweens.add({
      targets: bubble,
      alpha: 0,
      delay: 2000, // let the slogan linger (e.g. "You smell that? That's HIGH T")
      duration: 350,
      onComplete: () => {
        bubble.destroy();
        if (this.activeBubble === bubble) this.activeBubble = null;
      },
    });
  }

  // -------------------------------------------------------------------------
  //  Jon's "Robux Flex" — cosmetic coin toss that builds meter.
  // -------------------------------------------------------------------------
  throwRobux(owner) {
    playSound('taunt');
    const headY = owner.sprite.y - owner.sprite.displayHeight + 10;
    for (let i = 0; i < 7; i++) {
      const coin = this.physics.add.image(owner.x, headY, 'robux').setDepth(40);
      coin.body.setAllowGravity(true);
      coin.setVelocity(Phaser.Math.Between(-170, 170), Phaser.Math.Between(-520, -340));
      coin.setAngularVelocity(Phaser.Math.Between(-400, 400));
      this.coins.push(coin);
      this.tweens.add({
        targets: coin,
        alpha: 0,
        delay: 700,
        duration: 500,
        onComplete: () => {
          const idx = this.coins.indexOf(coin);
          if (idx >= 0) this.coins.splice(idx, 1);
          coin.destroy();
        },
      });
    }
    // floating "+R$" flex text
    const t = this.add
      .text(owner.x, headY - 20, '+R$', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '26px',
        color: '#2ecc71',
        stroke: '#0a3d22',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(41);
    this.tweens.add({ targets: t, y: t.y - 50, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  // small "not ready" cue when a cooldown move is mashed early
  flashCooldown(fighter, type) {
    const t = this.add
      .text(fighter.x, fighter.sprite.y - fighter.sprite.displayHeight - 30, 'cooldown', {
        fontFamily: 'Trebuchet MS, sans-serif',
        fontSize: '16px',
        color: '#cccccc',
      })
      .setOrigin(0.5)
      .setDepth(41);
    this.tweens.add({ targets: t, y: t.y - 20, alpha: 0, duration: 500, onComplete: () => t.destroy() });
  }

  // -------------------------------------------------------------------------
  update(time, delta) {
    // ONLINE guest: render the host's authoritative snapshots, ship our input.
    if (this.online === 'guest') return this.updateGuest(delta);

    // ONLINE host: feed the remote peer's latest input into f2, and broadcast a
    // snapshot of the whole scene at ~30Hz (covers every state incl. hitstop).
    if (this.online === 'host') {
      this.applyRemoteInput();
      this._snapAccum += delta;
      if (this._snapAccum >= 33) { this._snapAccum = 0; this.sendSnapshot(); }
    }

    // hitstop: hold both fighters frozen for a few frames after a hit connects,
    // so the impact reads with weight. Particles/camera-shake keep running.
    if (this.hitstopUntil) {
      if (this.time.now < this.hitstopUntil) {
        this._freezeFighters(true);
        return;
      }
      this.hitstopUntil = 0;
      this._freezeFighters(false);
    }

    if (this.roundOver) {
      // keep the victory celebration alive (racecars driving, glowsticks tracking)
      this.updateRacers(delta);
      this.updateCelebration();
      this.f1.followVisuals();
      this.f2.followVisuals();
      return;
    }

    // during the super cinematic, inputs/hits are frozen — only visuals run
    if (this.cinematic) {
      this.f1.followVisuals();
      this.f2.followVisuals();
      this.updateSwarm();
      this.updateRacers(delta);
      this.updateHUD();
      return;
    }

    // before FIGHT! (entry quotes): fighters stand still, just face off
    if (!this.fightStarted) {
      this.f1.faceTowards(this.f2.x);
      this.f2.faceTowards(this.f1.x);
      this.f1.followVisuals();
      this.f2.followVisuals();
      return;
    }

    // face each other
    this.f1.faceTowards(this.f2.x);
    this.f2.faceTowards(this.f1.x);

    if (this.bot1) this.bot1.think(time);
    if (this.bot) this.bot.think(time);
    this.f1.update(delta);
    this.f2.update(delta);

    this.resolveHits(this.f1, this.f2);
    this.resolveHits(this.f2, this.f1);

    this.updateSwarm();
    this.updateRacers(delta); // drive Jon's hamster racecars across the stage
    this.updateHUD();

    if (!this.f1.alive || !this.f2.alive) this.endByKO();
  }

  // Request a hitstop of N frames (≈ N/60 s). Overlapping requests take the max.
  freezeFor(frames) {
    if (this.roundOver || this.cinematic) return;
    const ms = frames * (1000 / 60);
    this.hitstopUntil = Math.max(this.hitstopUntil || 0, this.time.now + ms);
  }

  // Freeze (store + zero velocity, drop gravity, pause anims) or thaw both fighters.
  _freezeFighters(on) {
    for (const f of [this.f1, this.f2]) {
      if (!f || !f.sprite || !f.sprite.body) continue;
      const s = f.sprite;
      if (on) {
        if (f._frozen) continue;
        f._frozen = true;
        f._fz = { vx: s.body.velocity.x, vy: s.body.velocity.y, g: s.body.allowGravity };
        s.body.setVelocity(0, 0);
        s.body.allowGravity = false;
        s.anims.pause();
      } else if (f._frozen) {
        f._frozen = false;
        s.body.allowGravity = f._fz.g;
        s.body.setVelocity(f._fz.vx, f._fz.vy);
        s.anims.resume();
      }
    }
  }

  resolveHits(attacker, defender) {
    const hb = attacker.getActiveHitbox();
    if (!hb || !defender.alive) return;
    // only hit once per swing
    if (attacker._lastResolvedSwing === attacker.activeAttack.swingId) return;
    if (Phaser.Geom.Intersects.RectangleToRectangle(hb, defender.bounds())) {
      attacker._lastResolvedSwing = attacker.activeAttack.swingId;
      defender.takeHit(attacker, attacker.activeAttack);
      // screen shake scales with attack weight
      const intensity = attacker.activeAttack.type === 'heavy' ? 0.012 : 0.005;
      this.cameras.main.shake(attacker.activeAttack.type === 'heavy' ? 180 : 90, intensity);
    }
  }

  // -------------------------------------------------------------------------
  endByKO() {
    if (this.roundOver) return;
    this.roundOver = true;
    const winner = this.f1.alive ? this.f1 : this.f2;
    this.endRound(winner);
  }

  endByTime() {
    if (this.roundOver) return;
    this.roundOver = true;
    let winner;
    if (this.f1.hp > this.f2.hp) winner = this.f1;
    else if (this.f2.hp > this.f1.hp) winner = this.f2;
    else winner = null; // draw
    this.endRound(winner);
  }

  // Tally the round; if someone reached roundsToWin the match is over (→ finish),
  // otherwise announce the round result and reset for the next round.
  endRound(winner) {
    if (winner) this.wins[winner === this.f1 ? 0 : 1]++;
    const matchWinner = this.wins[0] >= this.roundsToWin ? this.f1 : this.wins[1] >= this.roundsToWin ? this.f2 : null;

    if (matchWinner || (!winner && Math.max(...this.wins) >= this.roundsToWin)) {
      this.matchOver = true;
      this.finish(matchWinner);
      return;
    }

    // round over but match continues — brief result, then reset
    playSound('ko');
    this.cameras.main.shake(260, 0.014);
    if (winner) this.showAnnounce(`${winner.cfg.name.toUpperCase()} TAKES ROUND ${this.roundNum}`, 1400);
    else this.showAnnounce(`ROUND ${this.roundNum} DRAW`, 1400);
    // freeze the loser's KO frame, then reset
    this.time.delayedCall(2200, () => this.resetRound());
  }

  resetRound() {
    this.roundNum++;
    this.timeLeft = COMBAT.ROUND_TIME;
    this.timerText.setText(`${this.timeLeft}`).setColor('#ffe24a');
    this.f1.resetForRound(this.startX[0], 1);
    this.f2.resetForRound(this.startX[1], -1);
    // clear any lingering projectiles/coins
    [this.swarm, this.racers].forEach((arr) => { if (arr) arr.length = 0; });
    this.roundOver = false;
    this.fightStarted = false;
    this.updateHUD();
    // short round intro: ROUND N → FIGHT!
    this.time.delayedCall(300, () => {
      this.showAnnounce(`ROUND ${this.roundNum}`, 700);
      playAnnouncer('round_one');
    });
    this.time.delayedCall(1300, () => {
      if (!this.fightStarted) this.startFight();
    });
    // any key still skips the brief countdown
    this.input.keyboard.once('keydown', () => { if (!this.fightStarted) this.startFight(); });
  }

  // Match over: NO scene switch. The winner celebrates in place on the lava
  // stage, then the Play Again Yes/No overlay (React) appears over it.
  finish(winner) {
    this.timerEvent.remove();
    this.input.keyboard.enabled = false;
    playSound('ko');
    playAnnouncer('ko');
    this.cameras.main.shake(380, 0.018);

    if (winner) {
      this.showAnnounce(`${winner.cfg.name.toUpperCase()} WINS!`, 1500);
      const winLine = winner.cfg.voice && winner.cfg.voice.win;
      if (winLine) this.time.delayedCall(1700, () => this.showAnnounce(winLine, 1900));
      this.time.delayedCall(800, () => this.celebrate(winner));
    } else {
      this.showAnnounce('DRAW!', 1500);
    }

    // tell the online guest the match is over so it shows the same result + overlay
    if (this.online === 'host' && this.net) {
      this.net.send('event', { kind: 'matchover', winnerKey: winner ? winner.cfg.key : null });
    }

    // surface Play Again over the still-running celebration (no screen change)
    this.time.delayedCall(4600, () => {
      this.game.events.emit('gauntlet:matchover', { winnerKey: winner ? winner.cfg.key : null });
    });
  }

  // Winner's signature victory celebration, played in-place.
  celebrate(winner) {
    this.celebration = { winner };
    playSound('crowd_cheer');
    playSound('super', { volume: 0.35 });

    // TURN TO FACE THE USER. Prefer the real front-facing VICTORY dance anim
    // (packed from the south direction); fall back to the static front sprite +
    // procedural sway if the dance sheet isn't present.
    this._hasDance = false;
    if (winner.sprite.anims) winner.sprite.anims.stop();
    winner.animated = false; // stop the in-fight anim state machine
    winner.buffTexture = false;
    winner.sprite.setFlipX(false);
    winner.sprite.setAngle(0);
    winner.sprite.setPosition(GAME_WIDTH / 2, GROUND_Y);
    // freeze the body so leftover movement/knockback velocity can't drift the
    // winner sideways off-screen during the celebration (update() skips f1.update
    // while roundOver, so nothing else damps it).
    winner.sprite.setVelocity(0, 0);
    winner.sprite.body.moves = false;

    const vKey = `${winner.cfg.key}_victory`;
    const vDef = this.cache.json.get(`${winner.cfg.key}_victory_def`);
    if (this.textures.exists(vKey) && vDef) {
      const animKey = `${vKey}_loop`;
      if (!this.anims.exists(animKey)) {
        const a = vDef.anims.victory;
        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers(vKey, { start: a.start, end: a.start + a.count - 1 }),
          frameRate: (a.fps || 10), repeat: -1,
        });
      }
      winner.sprite.setTexture(vKey);
      winner.sprite.setOrigin(0.5, vDef.footY / vDef.cell);
      const sc = (GAME_HEIGHT * 0.5) / vDef.charH;
      winner.baseScaleX = winner.baseScaleY = sc;
      winner.sprite.setScale(sc);
      winner.sprite.play(animKey);
      this._hasDance = true;
    } else {
      const frontTex = winner.cfg.spriteSheet;
      if (frontTex && this.textures.exists(frontTex)) {
        winner.sprite.setTexture(frontTex);
        winner.sprite.setOrigin(0.5, 1);
        const sc = (GAME_HEIGHT * 0.44) / winner.sprite.height;
        winner.baseScaleX = winner.baseScaleY = sc;
        winner.sprite.setScale(sc);
      }
    }

    // reset the camera to a clean default (the fight/super may have left it zoomed
    // or panned) so the winner frames cleanly
    this.cameras.main.setZoom(1);
    this.cameras.main.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    // fade the HUD out — it's meaningless during the win and its tall frame would
    // occlude the centered winner's head.
    if (this.hudParts) this.tweens.add({ targets: this.hudParts, alpha: 0, duration: 400 });

    if (winner.cfg.key === 'jevic') this.celebrateJevic(winner);
    else this.celebrateJon(winner);
  }

  // Jon: mobbed by hamster racecars while it RAINS Robux, doing a money dance.
  celebrateJon(winner) {
    // money dance: real frames if generated, else fake it by swaying the idle pose
    if (!this._hasDance) {
      this.tweens.add({ targets: winner.sprite, x: winner.x + 16, duration: 320, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.tweens.add({ targets: winner.sprite, angle: { from: -5, to: 5 }, duration: 320, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.tweens.add({ targets: winner.sprite, scaleY: winner.baseScaleY * 1.06, duration: 160, yoyo: true, repeat: -1, ease: 'Quad.out' });
    }

    // black sunglasses on Jon (positioned on his face each frame in updateCelebration)
    this.celebration.shades = this.makeShades(winner.sprite.displayWidth * 0.34);
    this.celebTimers = this.celebTimers || [];

    // Jon THROWS Robux up into the air from his hands in bursts
    this.celebTimers.push(this.time.addEvent({
      delay: 520, loop: true, callback: () => {
        const hx = winner.sprite.x;
        const hy = winner.sprite.y - winner.sprite.displayHeight * 0.5;
        for (let k = 0; k < 5; k++) {
          const coin = this.add.image(hx + Phaser.Math.Between(-20, 20), hy, 'robux').setDepth(34).setScale(Phaser.Math.FloatBetween(0.9, 1.5));
          this.tweens.add({ targets: coin, x: coin.x + Phaser.Math.Between(-160, 160), y: hy - Phaser.Math.Between(120, 240), angle: Phaser.Math.Between(180, 540), duration: 600, ease: 'Quad.out',
            onComplete: () => this.tweens.add({ targets: coin, y: GROUND_Y + 10, angle: coin.angle + 360, alpha: { from: 1, to: 0 }, duration: 900, ease: 'Quad.in', onComplete: () => coin.destroy() }) });
        }
      },
    }));

    // raining Robux
    this.celebTimers.push(this.time.addEvent({
      delay: 110, loop: true, callback: () => {
        const x = Phaser.Math.Between(40, GAME_WIDTH - 40);
        const coin = this.add.image(x, -30, 'robux').setDepth(30).setScale(Phaser.Math.FloatBetween(0.8, 1.6));
        this.tweens.add({ targets: coin, y: GROUND_Y + 10, angle: Phaser.Math.Between(180, 540), duration: Phaser.Math.Between(1100, 1900), ease: 'Quad.in', onComplete: () => { this.tweens.add({ targets: coin, alpha: 0, duration: 300, onComplete: () => coin.destroy() }); } });
      },
    }));

    // hamster racecars doing victory laps across the screen
    this.celebTimers.push(this.time.addEvent({
      delay: 650, loop: true, callback: () => {
        const dir = Math.random() < 0.5 ? 1 : -1;
        this.spawnHamsterRacer({ x: dir > 0 ? -120 : GAME_WIDTH + 120, dir, speed: 380 + Math.random() * 160, scale: 1.5, depth: 9 });
      },
    }));
  }

  // Jevic: the Terry-Crews "White Chicks" routine — hip-swaying dance, blowing
  // the whistle, waving neon glowsticks, mobbed by cheering mini-Jevics.
  celebrateJevic(winner) {
    // the dance: exaggerated hip sway + shoulder tilt + bob
    this.tweens.add({ targets: winner.sprite, x: winner.x + 22, duration: 360, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: winner.sprite, angle: { from: -7, to: 7 }, duration: 360, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: winner.sprite, scaleY: winner.baseScaleY * 1.08, duration: 180, yoyo: true, repeat: -1, ease: 'Quad.out' });

    // neon glowsticks (two waving capsules + additive glow) in a follower container
    const sticks = this.add.container(winner.x, 0).setDepth(31);
    const mk = (dx, tint) => {
      const glow = this.add.ellipse(dx, -26, 48, 74, tint, 0.4).setBlendMode('ADD');
      const s = this.add.rectangle(dx, 0, 10, 54, tint).setOrigin(0.5, 1).setBlendMode('ADD');
      s.setStrokeStyle(2, 0xffffff, 0.85);
      return { s, glow };
    };
    const gL = mk(-46, 0x39ff14); // neon green
    const gR = mk(46, 0xff2fb0); // neon pink
    sticks.add([gL.glow, gL.s, gR.glow, gR.s]);
    this.celebration.sticks = { sticks };
    this.tweens.add({ targets: gL.s, angle: { from: -40, to: 30 }, duration: 300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: gR.s, angle: { from: 40, to: -30 }, duration: 300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    // mini-Jevics gathering around him, bobbing and cheering
    const squad = [-150, 150, -230, 230, -90, 90];
    squad.forEach((dx, i) => {
      this.time.delayedCall(i * 140, () => {
        if (!this.scene.isActive()) return;
        const m = this.add.image(winner.x + dx, GROUND_Y, 'jevic_fight').setOrigin(0.5, 1).setDepth(dx < 0 ? 7 : 9).setScale(0.55);
        m.setFlipX(dx > 0);
        this.tweens.add({ targets: m, y: GROUND_Y - 26, duration: 260 + (i % 3) * 40, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      });
    });

    // repeating whistle blasts: TWEEEET! + rings
    this.celebTimers = this.celebTimers || [];
    this.celebTimers.push(this.time.addEvent({
      delay: 1100, loop: true, callback: () => {
        playSound('whistle');
        const mx = winner.x + winner.facing * 14;
        const my = winner.sprite.y - winner.sprite.displayHeight * 0.82;
        for (let k = 0; k < 2; k++) {
          this.time.delayedCall(k * 120, () => {
            const ring = this.add.circle(mx, my, 8, 0xffffff, 0).setStrokeStyle(3, 0xfff2c0).setDepth(40);
            this.tweens.add({ targets: ring, scale: 7, alpha: 0, duration: 520, ease: 'Cubic.out', onComplete: () => ring.destroy() });
          });
        }
      },
    }));
    playSound('whistle');
  }

  // per-frame celebration upkeep (glowsticks + sunglasses follow the swaying winner)
  updateCelebration() {
    const c = this.celebration;
    if (!c) return;
    const w = c.winner.sprite;
    if (c.sticks) c.sticks.sticks.setPosition(w.x, w.y - w.displayHeight * 0.55);
    if (c.shades) { c.shades.setPosition(w.x, w.y - w.displayHeight * 0.84); c.shades.setAngle(w.angle); }
  }

  // A pair of black sunglasses (two lenses + bridge + temples + glint).
  makeShades(width) {
    const c = this.add.container(0, 0).setDepth(34);
    const lensW = width * 0.46, lensH = width * 0.36, gap = width * 0.14;
    const g = this.add.graphics();
    g.fillStyle(0x080808, 1);
    g.fillRoundedRect(-lensW - gap / 2, -lensH / 2, lensW, lensH, 3);
    g.fillRoundedRect(gap / 2, -lensH / 2, lensW, lensH, 3);
    g.lineStyle(Math.max(2, width * 0.06), 0x080808, 1);
    g.beginPath(); g.moveTo(-gap / 2, -lensH * 0.15); g.lineTo(gap / 2, -lensH * 0.15); g.strokePath(); // bridge
    g.fillRect(-lensW - gap / 2 - width * 0.12, -lensH * 0.22, width * 0.12, width * 0.05); // left temple
    g.fillRect(lensW + gap / 2, -lensH * 0.22, width * 0.12, width * 0.05); // right temple
    g.fillStyle(0xffffff, 0.55);
    g.fillRect(-lensW - gap / 2 + 2, -lensH / 2 + 2, width * 0.1, width * 0.05); // glints
    g.fillRect(gap / 2 + 2, -lensH / 2 + 2, width * 0.1, width * 0.05);
    c.add(g);
    return c;
  }

  // ===========================================================================
  //  ONLINE (Colyseus, host-authoritative relay)
  // ===========================================================================
  setupNet() {
    const net = this.net;
    if (this.online === 'host') {
      net.on('input', (m) => { this._remoteInputRaw = m; });
    } else {
      net.on('snapshot', (m) => { this._snap = m; });
      net.on('event', (e) => this.onNetEvent(e));
    }
    net.on('left', () => this.onOpponentLeft());
  }

  // HOST: copy the guest's held-input into f2's synthetic controls, edge-
  // triggering the buttons the Fighter reads via Keyboard.JustDown (_justDown).
  applyRemoteInput() {
    const c = this.remoteCtrl;
    if (!c) return;
    const r = this._remoteInputRaw || {};
    const prev = this._remotePrev || {};
    for (const key of ['left', 'right', 'up', 'down', 'block']) c[key].isDown = !!r[key];
    for (const key of ['punch', 'kick', 'special']) {
      if (r[key] && !prev[key]) c[key]._justDown = true; // rising edge → one press
      c[key].isDown = !!r[key];
    }
    this._remotePrev = r;
  }

  // HOST: broadcast the authoritative scene state for the guest to render.
  sendSnapshot() {
    if (!this.net) return;
    this.net.send('snapshot', {
      a: this.snapState(this.f1),
      b: this.snapState(this.f2),
      t: this.timeLeft,
      w: this.wins,
      rn: this.roundNum,
      ro: this.roundOver,
    });
  }

  snapState(f) {
    const s = f.sprite;
    return {
      x: Math.round(s.x), y: Math.round(s.y),
      fx: s.flipX, sx: +s.scaleX.toFixed(3), sy: +s.scaleY.toFixed(3),
      a: Math.round(s.angle),
      hp: f.hp, mt: Math.round(f.meter), alive: f.alive,
      an: f.currentAnim || 'idle', pf: f.animPrefix || f.cfg.key,
    };
  }

  // GUEST: ship local input, render the latest snapshot, keep the HUD in sync.
  updateGuest(delta) {
    this.sendLocalInput();
    if (this._snap) {
      this.applyFighterState(this.f1, this._snap.a);
      this.applyFighterState(this.f2, this._snap.b);
      this.timeLeft = this._snap.t;
      this.wins = this._snap.w || this.wins;
      this.roundNum = this._snap.rn || this.roundNum;
      if (this.timerText) {
        this.timerText.setText(`${this.timeLeft}`);
        this.timerText.setColor(this.timeLeft <= 10 ? '#ff5555' : '#ffe24a');
      }
    }
    this.f1.followVisuals();
    this.f2.followVisuals();
    this.updateRacers(delta);
    this.updateHUD();
  }

  sendLocalInput() {
    const c = this.localCtrl;
    if (!c || !this.net) return;
    this.net.send('input', {
      left: c.left.isDown, right: c.right.isDown, up: c.up.isDown, down: c.down.isDown,
      punch: c.punch.isDown, kick: c.kick.isDown, special: c.special.isDown, block: c.block.isDown,
    });
  }

  applyFighterState(f, d) {
    if (!d) return;
    const s = f.sprite;
    s.x = d.x; s.y = d.y;
    s.setFlipX(d.fx);
    s.setScale(d.sx, d.sy);
    s.angle = d.a;
    f.hp = d.hp; f.meter = d.mt; f.alive = d.alive;
    f.facing = d.fx ? -1 : 1;
    // play the host's current animation if it (or the skin) changed
    if (f.animated && (d.an !== f._netAnim || d.pf !== f._netPrefix)) {
      f._netAnim = d.an; f._netPrefix = d.pf;
      const key = `${d.pf}_${d.an}`;
      if (this.anims.exists(key)) s.play(key, true);
    }
  }

  // GUEST: react to the host's announcement / VO / match-over cues.
  onNetEvent(e) {
    if (!e) return;
    if (e.kind === 'announce') this.showAnnounce(e.text, e.holdMs);
    else if (e.kind === 'vo') playAnnouncer(e.key);
    else if (e.kind === 'matchover') {
      this.roundOver = true;
      this.game.events.emit('gauntlet:matchover', { winnerKey: e.winnerKey });
    }
  }

  onOpponentLeft() {
    if (this._leftHandled) return;
    this._leftHandled = true;
    this.roundOver = true;
    this.showAnnounce('OPPONENT LEFT', 2000);
    this.time.delayedCall(1800, () => this.game.events.emit('gauntlet:matchover', { winnerKey: null }));
  }
}
