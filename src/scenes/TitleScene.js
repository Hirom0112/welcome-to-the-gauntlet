import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, SCENES } from '../config/constants.js';
import { buildVolcanoBackground } from '../gfx/volcanoBackground.js';
import { buildTrophy } from '../gfx/trophy.js';

export default class TitleScene extends Phaser.Scene {
  constructor() {
    super(SCENES.TITLE);
  }

  create() {
    buildVolcanoBackground(this, { withEmbers: true });

    const cx = GAME_WIDTH / 2;

    // --- Title ---
    const title = this.add
      .text(cx, 180, 'WELCOME TO\nGAUNTLET', {
        fontFamily: 'Arial Black, Impact, sans-serif',
        fontSize: '96px',
        color: '#ffdd55',
        align: 'center',
        stroke: '#5a1500',
        strokeThickness: 12,
        lineSpacing: -10,
        shadow: { offsetX: 0, offsetY: 6, color: '#000', blur: 12, fill: true },
      })
      .setOrigin(0.5);
    title.setScale(0.9);
    this.tweens.add({
      targets: title,
      scale: 1.0,
      duration: 1600,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });

    // --- Subtitle ---
    this.add
      .text(cx, 320, 'Fight for the Gauntlet Cup', {
        fontFamily: 'Trebuchet MS, sans-serif',
        fontSize: '34px',
        color: '#ffeecc',
        fontStyle: 'italic',
        stroke: '#3a0f00',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    // --- Trophy ---
    const trophy = buildTrophy(this, cx, 470, 1.4);
    this.tweens.add({
      targets: trophy,
      y: 458,
      duration: 1400,
      ease: 'Sine.inOut',
      yoyo: true,
      repeat: -1,
    });

    // --- Blinking prompt ---
    const prompt = this.add
      .text(cx, 640, 'PRESS ANY KEY TO START', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '30px',
        color: '#ffffff',
        stroke: '#000',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.tweens.add({
      targets: prompt,
      alpha: 0.15,
      duration: 600,
      yoyo: true,
      repeat: -1,
    });

    // --- Any key starts ---
    this.input.keyboard.once('keydown', () => this.startGame());
    this.input.once('pointerdown', () => this.startGame());
  }

  startGame() {
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start(SCENES.SELECT);
    });
  }
}
