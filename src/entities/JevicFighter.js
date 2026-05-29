import Phaser from 'phaser';
import Fighter from './Fighter.js';
import { GAME_WIDTH, GROUND_Y } from '../config/constants.js';
import { playSound, playAnnouncer } from '../config/audio.js';

// Jevic "Coach" — the slow heavy.
//   signature : silver whistle on a black lanyard
//   special   : Whistle — Summon the Team (3 mini-Jevic swarm from the edges)
//   taunt     : Coach's Pep Talk (builds meter, "+10", callout)
//   super     : Alley-Oop Slam (5-phase cinematic, 30 dmg)
export default class JevicFighter extends Fighter {
  // ----- signature: whistle on a lanyard -----
  buildSignature() {
    const c = this.scene.add.container(this.x, this.sprite.y - 130).setDepth(11);
    const g = this.scene.add.graphics();
    // black lanyard (V from shoulders to chest)
    g.lineStyle(4, 0x111111, 1);
    g.beginPath();
    g.moveTo(-22, -10);
    g.lineTo(0, 24);
    g.lineTo(22, -10);
    g.strokePath();
    // silver whistle
    g.fillStyle(0xcfd4da, 1);
    g.fillRoundedRect(-11, 22, 22, 13, 4);
    g.fillStyle(0x9aa0a8, 1);
    g.fillRect(8, 25, 7, 5); // mouthpiece
    g.fillStyle(0x444a52, 1);
    g.fillCircle(-2, 28, 2.4); // air hole
    c.add(g);
    this.signature = c;
  }

  updateSignature() {
    if (!this.signature) return;
    const neckY = this.sprite.y - this.sprite.displayHeight * 0.74;
    this.signature.setPosition(this.x, neckY);
    this.signature.scaleX = this.facing === -1 ? -1 : 1;
    this.signature.scaleY = this.sprite.scaleY; // squash with crouch/cinematic
  }

  // =========================================================================
  //  SPECIAL: Whistle — Summon the Team
  // =========================================================================
  doSpecial() {
    playSound('whistle');
    const scene = this.scene;

    // --- whistle blow: windup pop + puff + expanding sound-wave rings ---
    scene.tweens.add({
      targets: this.sprite,
      scaleX: { from: this.baseScaleX, to: this.baseScaleX * 1.08 },
      duration: 130,
      yoyo: true,
    });

    const mx = this.x + this.facing * 14;
    const my = this.sprite.y - this.sprite.displayHeight * 0.82;

    // air puff at the mouthpiece
    const puff = scene.add
      .particles(mx, my, 'dot', {
        lifespan: 360,
        speed: { min: 30, max: 95 },
        angle: this.facing > 0 ? { min: -32, max: 32 } : { min: 148, max: 212 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 0.85, end: 0 },
        tint: 0xffffff,
        quantity: 12,
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(40);
    puff.explode(12);
    scene.time.delayedCall(420, () => puff.destroy());

    // three expanding sound-wave rings
    for (let k = 0; k < 3; k++) {
      scene.time.delayedCall(k * 130, () => {
        if (scene.roundOver) return;
        const ring = scene.add.circle(mx, my, 8, 0xffffff, 0).setStrokeStyle(3, 0xfff2c0).setDepth(40);
        scene.tweens.add({
          targets: ring,
          scale: 7,
          alpha: 0,
          duration: 520,
          ease: 'Cubic.out',
          onComplete: () => ring.destroy(),
        });
      });
    }

    // TWEEEET!
    const t = scene.add
      .text(mx + this.facing * 8, my - 26, 'TWEEEET!', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '22px',
        color: '#ffe24a',
        stroke: '#5a3a00',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(41)
      .setScale(0.4);
    scene.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.out' });
    scene.tweens.add({ targets: t, alpha: 0, y: my - 52, delay: 520, duration: 400, onComplete: () => t.destroy() });

    // summon once the whistle has sounded
    scene.time.delayedCall(260, () => this.summonTeam());
  }

  summonTeam() {
    const scene = this.scene;
    const opp = scene.otherFighter(this);

    // a whole tiny squad — capped so the screen doesn't flood
    const mine = scene.swarm.filter((s) => s.owner === this).length;
    if (mine >= 6) return;

    const MINI_SCALE = 0.5; // real Jevic sprite, shrunk to a mini coach (still readable)
    const squad = [
      { fromLeft: true, speed: 230 },
      { fromLeft: false, speed: 250 },
      { fromLeft: true, speed: 215 },
      { fromLeft: false, speed: 265 },
      { fromLeft: true, speed: 240 },
      { fromLeft: false, speed: 225 },
    ];
    squad.forEach((s, i) => {
      scene.time.delayedCall(i * 110, () => {
        if (scene.roundOver) return;
        const sx = s.fromLeft ? -30 : GAME_WIDTH + 30;
        const targetX = opp.alive ? opp.x : GAME_WIDTH / 2;
        const dir = targetX >= sx ? 1 : -1;
        const mini = scene.spawnSwarmUnit(this, {
          texture: 'jevic_fight', // the REAL Jevic art, just smaller
          x: sx,
          y: GROUND_Y - 210 * MINI_SCALE * 0.5, // feet on the floor
          vx: dir * s.speed,
          vy: 0,
          gravity: false,
          damage: 5,
          scale: MINI_SCALE,
        });
        if (mini) {
          // scurrying wobble so the little coaches feel alive
          scene.tweens.add({
            targets: mini,
            angle: { from: -6, to: 6 },
            duration: 130,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.inOut',
          });
        }
      });
    });
  }

  // =========================================================================
  //  TAUNT: Coach's Pep Talk  (meter handled by base tryTaunt; this is flair)
  // =========================================================================
  doTaunt() {
    playSound('pep_talk_yell');
    const headY = this.sprite.y - this.sprite.displayHeight - 6;
    const plus = this.scene.add
      .text(this.x, headY, '+10', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '28px',
        color: '#ffe24a',
        stroke: '#5a3a00',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(41);
    this.scene.tweens.add({
      targets: plus,
      y: headY - 46,
      alpha: 0,
      duration: 900,
      onComplete: () => plus.destroy(),
    });

    const calls = ['LET’S GO!', 'FOCUS UP!', 'LOCK IN!'];
    const call = this.scene.add
      .text(this.x, headY + 26, Phaser.Utils.Array.GetRandom(calls), {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '20px',
        color: '#ffffff',
        stroke: '#000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(41);
    this.scene.tweens.add({
      targets: call,
      alpha: 0,
      delay: 500,
      duration: 400,
      onComplete: () => call.destroy(),
    });
  }

  // =========================================================================
  //  SUPER: Alley-Oop Slam — 5-phase cinematic (~2.1s)
  // =========================================================================
  doSuper() {
    const scene = this.scene;
    const cam = scene.cameras.main;
    const opp = scene.otherFighter(this);
    const center = GAME_WIDTH / 2;

    this.state = 'super';
    scene.cinematic = true;
    this.facing = opp.x >= this.x ? 1 : -1;
    this.sprite.setFlipX(this.facing === -1);

    scene.showAnnounce(`${this.cfg.name.toUpperCase()}: ${this.cfg.superName}!`, 600);

    // ---- Phase 1: wind-up (0.5s) ----
    const tint = scene.add
      .rectangle(0, 0, GAME_WIDTH, scene.scale.height, 0xff6a1e, 0.2)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(70);
    playSound('crowd_cheer');
    this.sprite.setVelocity(0, 0);
    this.sprite.setScale(this.baseScaleX, this.baseScaleY * 0.7); // deep crouch
    cam.zoomTo(1.08, 500);

    // ---- Phase 2: launch (0.3s) ----
    scene.time.delayedCall(500, () => {
      this.sprite.setScale(this.baseScaleX, this.baseScaleY);
      this.sprite.body.setAllowGravity(false);
      this.sprite.setVelocity(0, 0);
      // leap off the top of the screen
      scene.tweens.add({ targets: this.sprite, y: -120, duration: 280, ease: 'Quad.in' });
      scene.dustBurst(this.x, GROUND_Y, 10);
      cam.pan(Phaser.Math.Linear(center, opp.x, 0.45), scene.scale.height / 2, 320);
    });

    // ---- Phase 3: alley-oop pass (0.4s) ----
    let ball;
    scene.time.delayedCall(800, () => {
      const jonLeft = opp.x < center;
      const startX = jonLeft ? GAME_WIDTH + 40 : -40; // enters from the side OPPOSITE Jon
      // real flaming basketball (sprite is 417x588 with fire above — scale to ~64px ball)
      ball = scene.add.image(startX, 160, 'fire_basketball').setDepth(14).setDisplaySize(70, 99);
      scene.tweens.add({ targets: ball, angle: 360, duration: 700, repeat: -1 });
      const trail = scene.add.particles(0, 0, 'dot', {
        follow: ball,
        lifespan: 320,
        speed: { min: 10, max: 40 },
        scale: { start: 0.7, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [0xff3a00, 0xff7a1e, 0xffc24a],
        frequency: 16,
        blendMode: 'ADD',
      });
      trail.setDepth(13);
      this._ball = ball;
      this._ballTrail = trail;
      playSound('alley_oop_swoosh');
      scene.tweens.add({
        targets: ball,
        x: opp.x,
        y: 90,
        duration: 380,
        ease: 'Sine.out',
      });
    });

    // ---- Phase 4: the dunk (descend + impact) ----
    scene.time.delayedCall(1200, () => {
      this.sprite.setPosition(opp.x, 40); // catch the ball at the top, above Jon
      this.sprite.setTint(0xfff0c0); // "dunk pose" placeholder flash
      scene.tweens.add({
        targets: this.sprite,
        y: GROUND_Y,
        duration: 170,
        ease: 'Quad.in',
        onComplete: () => this.slamImpact(opp),
      });
    });

    // ---- Phase 5: the flex (0.6s) then return ----
    scene.time.delayedCall(1560, () => {
      this.sprite.clearTint();
      // hang as if gripping the rim
      scene.tweens.add({ targets: this.sprite, y: GROUND_Y - 110, duration: 160, yoyo: true, hold: 280 });
      playAnnouncer('posterized');
      const post = scene.add
        .text(this.x, GROUND_Y - 200, 'POSTERIZED', {
          fontFamily: 'Arial Black, sans-serif',
          fontSize: '46px',
          color: '#ffe24a',
          stroke: '#5a1500',
          strokeThickness: 8,
        })
        .setOrigin(0.5)
        .setDepth(60)
        .setScale(0.3);
      scene.tweens.add({ targets: post, scale: 1, duration: 250, ease: 'Back.out' });
      scene.tweens.add({ targets: post, alpha: 0, delay: 700, duration: 300, onComplete: () => post.destroy() });
    });

    // ---- cleanup / restore control (~2.1s total) ----
    scene.time.delayedCall(2100, () => {
      this.sprite.body.setAllowGravity(true);
      this.sprite.clearTint();
      cam.zoomTo(1, 300);
      cam.pan(center, scene.scale.height / 2, 300);
      scene.tweens.add({ targets: tint, alpha: 0, duration: 250, onComplete: () => tint.destroy() });
      if (this._ball) this._ball.destroy();
      if (this._ballTrail) this._ballTrail.destroy();
      scene.cinematic = false;
      if (this.state === 'super') this.state = 'idle';
    });
  }

  slamImpact(opp) {
    const scene = this.scene;
    const cam = scene.cameras.main;

    cam.shake(500, 0.025);
    cam.flash(80, 255, 255, 255);
    scene.fireBurst(this.x, GROUND_Y - 40, 30);
    playSound('dunk_impact');
    playSound('crowd_cheer');
    if (this._ball) {
      this._ball.destroy();
      this._ball = null;
    }

    // brief freeze-frame for impact emphasis
    scene.physics.world.pause();
    scene.time.delayedCall(50, () => scene.physics.world.resume());

    // 30 damage + launch if Jon is within 200px of the slam point
    if (opp.alive && Math.abs(opp.x - this.x) <= 200) {
      const dir = opp.x >= this.x ? 1 : -1;
      opp.takeHit(
        this,
        { type: 'super', damage: 30, knockback: 0 }, // Alley-Oop Slam hits for 30
        { launch: { x: dir * 350, y: -450 } }
      );
    }
  }
}
