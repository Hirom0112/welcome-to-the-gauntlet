import Phaser from 'phaser';
import Fighter from './Fighter.js';
import { playSound, playAnnouncer } from '../config/audio.js';

// Jon "Squeaks" — the Blond Bruiser.
//   signature : flowing blond Hemsworth hair (sways with movement)
//   special   : Release the Hamsters (3 bouncing low projectiles)
//   taunt     : Robux Flex (tosses coins, builds meter)
//   super     : High-T Hulkout (1.5x damage for 8s, scale up + red aura)
export default class JonFighter extends Fighter {
  // ----- signature: flowing blond hair -----
  buildSignature() {
    if (!this.cfg.hair) return;
    const { color, highlight } = this.cfg.hair;
    const c = this.scene.add.container(this.x, this.sprite.y - 168).setDepth(11);
    const g = this.scene.add.graphics();

    // a swept top + shoulder-length locks, drawn hanging down from the crown
    g.fillStyle(color, 1);
    g.fillEllipse(0, -4, 68, 36);
    g.fillRoundedRect(-36, -6, 17, 44, 8);
    g.fillRoundedRect(19, -6, 17, 44, 8);
    g.fillRoundedRect(-9, 2, 20, 48, 8);
    g.fillStyle(highlight, 0.9);
    g.fillRoundedRect(-28, -4, 5, 34, 3);
    g.fillRoundedRect(9, -2, 5, 32, 3);

    c.add(g);
    this.signature = c;
    this.hairWavePhase = Math.random() * Math.PI * 2;
  }

  updateSignature() {
    const h = this.signature;
    if (!h) return;
    h.setPosition(this.x, this.sprite.y - this.sprite.displayHeight + 18);

    const vx = this.sprite.body.velocity.x;
    const vy = this.sprite.body.velocity.y;

    // lean opposite to motion (hair trails behind), flare up when rising
    this.hairWavePhase += 0.2;
    const flutter = Math.sin(this.hairWavePhase) * 0.05;
    const leanFromMove = Phaser.Math.Clamp(-vx / 1600, -0.5, 0.5);
    const leanFromJump = Phaser.Math.Clamp(-vy / 4000, -0.35, 0.35);
    h.rotation = leanFromMove + flutter;
    h.scaleY = 1 + Math.max(0, -vy / 1600) * 0.4;
    h.scaleX = this.facing === -1 ? -1 : 1;
    h.y += leanFromJump * 14;
  }

  onKnockOut() {
    if (this.signature) {
      this.scene.tweens.add({
        targets: this.signature,
        angle: this.facing * -90,
        alpha: 0.6,
        duration: 500,
      });
    }
  }

  // ----- special / taunt (scene owns the projectiles + coins) -----
  doSpecial() {
    this.scene.releaseHamsters(this);
  }

  doTaunt() {
    this.scene.throwRobux(this);
  }

  // ----- super: High-T Hulkout -----
  doSuper() {
    this.state = 'super';
    playSound('super');
    this.scene.cameras.main.shake(250, 0.012);

    this.damageMultiplier = 1.5;
    this.speedMul = 0.55; // lumbering while massive
    // HIGH-T: become the hulked-out form — BIGGER, SLOWER, and still throwing REAL
    // jab/kick/uppercut/sweep. Hot-swap to the muscular animated skin ('jonhight').
    // If that sheet isn't loaded, fall back to the static buff sprite (procedural
    // lunges via Fighter.startMove's buffTexture path), and finally to a recolor.
    this._buffSwapped = this.animated && this.swapSkin('jonhight', 1.6);
    if (!this._buffSwapped) {
      this._sbX = this.baseScaleX;
      this._sbY = this.baseScaleY;
      this.baseScaleX = this._sbX * 1.6;
      this.baseScaleY = this._sbY * 1.6;
      if (this.animated && this.scene.textures.exists('jon_hight')) {
        this.buffTexture = true; // static muscular sprite owns the display
        this.sprite.anims.stop();
        this.sprite.setTexture('jon_hight');
        this.sprite.setFlipX(this.facing === -1);
      } else {
        this.sprite.setTint(0xff5544); // last-resort recolor
      }
      this.sprite.setScale(this.baseScaleX, this.baseScaleY);
    }

    const aura = this.scene.add.particles(0, 0, 'dot', {
      follow: this.sprite,
      lifespan: 600,
      speed: { min: 40, max: 120 },
      scale: { start: 0.8, end: 0 },
      alpha: { start: 0.7, end: 0 },
      tint: [0xff3322, 0xff7744, 0xffaa55],
      frequency: 30,
      blendMode: 'ADD',
    });
    aura.setDepth(9);
    this.superAura = aura;

    this.scene.showAnnounce('I GOT HIGH T!');
    playAnnouncer('high_t');

    // revert the buff after 8s
    this.scene.time.delayedCall(8000, () => {
      this.damageMultiplier = 1;
      this.speedMul = 1;
      if (this._buffSwapped) {
        // restore the normal Jon skin + scale (swapSkin recomputes both)
        this.swapSkin(this.cfg.key, 1);
        this._buffSwapped = false;
      } else {
        this.baseScaleX = this._sbX;
        this.baseScaleY = this._sbY;
        if (this.buffTexture) {
          this.buffTexture = false;
          this.sprite.setTexture(`${this.cfg.key}_anim`);
          this.currentAnim = null;
          this.setAnim('idle');
        }
        this.sprite.setScale(this.baseScaleX, this.baseScaleY);
      }
      this.sprite.clearTint();
      if (this.superAura) {
        this.superAura.stop();
        this.scene.time.delayedCall(700, () => this.superAura && this.superAura.destroy());
      }
    });

    // hulkout is a buff, not an attack — return control quickly
    this.scene.time.delayedCall(400, () => {
      if (this.state === 'super') this.state = 'idle';
    });
  }
}
