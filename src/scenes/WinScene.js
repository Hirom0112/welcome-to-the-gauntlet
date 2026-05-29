import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, SCENES } from '../config/constants.js';
import { characters } from '../config/characters.js';
import { buildVolcanoBackground } from '../gfx/volcanoBackground.js';
import { buildTrophy } from '../gfx/trophy.js';
import { playSound } from '../config/audio.js';

export default class WinScene extends Phaser.Scene {
  constructor() {
    super(SCENES.WIN);
  }

  init(data) {
    this.winnerKey = data.winnerKey; // null = draw
  }

  create() {
    this.cameras.main.fadeIn(400, 0, 0, 0);
    buildVolcanoBackground(this, { withEmbers: true });

    const cx = GAME_WIDTH / 2;
    const winner = this.winnerKey ? characters[this.winnerKey] : null;

    const headline = winner
      ? `${winner.name.toUpperCase()} WINS\nTHE GAUNTLET CUP`
      : 'DRAW —\nNO CHAMPION';

    const title = this.add
      .text(cx, 170, headline, {
        fontFamily: 'Arial Black, Impact, sans-serif',
        fontSize: '70px',
        color: '#ffdd55',
        align: 'center',
        stroke: '#5a1500',
        strokeThickness: 12,
        lineSpacing: -6,
        shadow: { offsetX: 0, offsetY: 6, color: '#000', blur: 12, fill: true },
      })
      .setOrigin(0.5)
      .setScale(0.2)
      .setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 500, ease: 'Back.out' });

    // trophy lift + spin celebration
    const trophy = buildTrophy(this, cx, 470, 0.2);
    trophy.setAlpha(0);
    this.time.delayedCall(400, () => {
      playSound('crowd');
      this.tweens.add({
        targets: trophy,
        alpha: 1,
        scale: 2.0,
        y: 440,
        duration: 700,
        ease: 'Back.out',
      });
      // continuous celebratory bob
      this.time.delayedCall(750, () => {
        this.tweens.add({
          targets: trophy,
          y: 420,
          duration: 1200,
          ease: 'Sine.inOut',
          yoyo: true,
          repeat: -1,
        });
      });
      // golden burst
      const burst = this.add.particles(cx, 460, 'dot', {
        lifespan: 1100,
        speed: { min: 120, max: 320 },
        scale: { start: 0.9, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xffe24a, 0xffd24a, 0xfff2b0],
        quantity: 40,
        blendMode: 'ADD',
        emitting: false,
      });
      burst.explode(60);
    });

    // hype phrase (placeholder swap point)
    if (winner) {
      this.add
        .text(cx, 590, `“${winner.hypePhrase}”`, {
          fontFamily: 'Trebuchet MS, sans-serif',
          fontSize: '26px',
          color: '#ffeecc',
          fontStyle: 'italic',
        })
        .setOrigin(0.5);
    }

    // After the celebration, hand control back to React, which shows the
    // "PLAY AGAIN?" overlay on top of this frozen win screen.
    this.time.delayedCall(2200, () => {
      this.game.events.emit('gauntlet:matchover', { winnerKey: this.winnerKey });
    });
  }
}
