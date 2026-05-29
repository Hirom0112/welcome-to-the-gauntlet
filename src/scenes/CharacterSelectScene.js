import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, SCENES } from '../config/constants.js';
import { characters, characterOrder } from '../config/characters.js';
import { buildVolcanoBackground } from '../gfx/volcanoBackground.js';

// Player 1: A/D switch, SPACE confirm.  Player 2: ←/→ switch, ENTER confirm.
export default class CharacterSelectScene extends Phaser.Scene {
  constructor() {
    super(SCENES.SELECT);
  }

  create() {
    buildVolcanoBackground(this, { withEmbers: false });
    this.cameras.main.fadeIn(300, 0, 0, 0);

    this.add
      .text(GAME_WIDTH / 2, 60, 'CHOOSE YOUR FIGHTER', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '52px',
        color: '#ffdd55',
        stroke: '#5a1500',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    // per-player selection state
    this.sel = {
      p1: { index: 0, confirmed: false },
      p2: { index: 1 % characterOrder.length, confirmed: false },
    };

    this.panels = {
      p1: this.buildPanel('p1', 'PLAYER 1', GAME_WIDTH * 0.27, 0x3a86ff),
      p2: this.buildPanel('p2', 'PLAYER 2', GAME_WIDTH * 0.73, 0xff5a5a),
    };

    this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 56,
        'P1:  A / D  switch    SPACE  confirm          P2:  ← / →  switch    ENTER  confirm',
        {
          fontFamily: 'Trebuchet MS, sans-serif',
          fontSize: '22px',
          color: '#ffeecc',
        }
      )
      .setOrigin(0.5);

    this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 26,
        'In fight  —  P1: F light  G heavy  H super  R special  T taunt    •    P2: K light  L heavy  ; super  , special  . taunt',
        {
          fontFamily: 'Trebuchet MS, sans-serif',
          fontSize: '17px',
          color: '#ffcc88',
        }
      )
      .setOrigin(0.5);

    this.refresh('p1');
    this.refresh('p2');

    // --- input ---
    const k = this.input.keyboard;
    k.on('keydown-A', () => this.move('p1', -1));
    k.on('keydown-D', () => this.move('p1', 1));
    k.on('keydown-SPACE', () => this.confirm('p1'));

    k.on('keydown-LEFT', () => this.move('p2', -1));
    k.on('keydown-RIGHT', () => this.move('p2', 1));
    k.on('keydown-ENTER', () => this.confirm('p2'));
  }

  buildPanel(player, label, x, accent) {
    const top = 140;
    const w = 420;
    const h = 460;

    const container = this.add.container(x, top + h / 2);

    const frame = this.add.graphics();
    frame.fillStyle(0x000000, 0.45);
    frame.fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    frame.lineStyle(5, accent, 1);
    frame.strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
    container.add(frame);

    const labelText = this.add
      .text(0, -h / 2 + 34, label, {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '30px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    container.add(labelText);

    // portrait placeholder (recolored per selected character in refresh())
    const portrait = this.add.graphics();
    container.add(portrait);

    const portraitName = this.add
      .text(0, -20, '', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '40px',
        color: '#ffffff',
        stroke: '#000',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    container.add(portraitName);

    const nameText = this.add
      .text(0, h / 2 - 110, '', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '36px',
        color: '#ffdd55',
      })
      .setOrigin(0.5);
    container.add(nameText);

    const tagText = this.add
      .text(0, h / 2 - 70, '', {
        fontFamily: 'Trebuchet MS, sans-serif',
        fontSize: '20px',
        color: '#ffeecc',
        fontStyle: 'italic',
        align: 'center',
        wordWrap: { width: w - 60 },
      })
      .setOrigin(0.5);
    container.add(tagText);

    const status = this.add
      .text(0, h / 2 - 28, '', {
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '22px',
        color: '#66ff88',
      })
      .setOrigin(0.5);
    container.add(status);

    return { container, frame, accent, w, h, portrait, portraitName, nameText, tagText, status };
  }

  move(player, dir) {
    const s = this.sel[player];
    if (s.confirmed) return;
    s.index = (s.index + dir + characterOrder.length) % characterOrder.length;
    this.refresh(player);
    this.tweens.add({
      targets: this.panels[player].container,
      scale: { from: 0.96, to: 1 },
      duration: 120,
    });
  }

  confirm(player) {
    const s = this.sel[player];
    s.confirmed = !s.confirmed; // allow toggling back out
    this.refresh(player);
    if (this.sel.p1.confirmed && this.sel.p2.confirmed) {
      this.startFight();
    }
  }

  refresh(player) {
    const s = this.sel[player];
    const p = this.panels[player];
    const c = characters[characterOrder[s.index]];

    // portrait box
    p.portrait.clear();
    p.portrait.fillStyle(c.color, 1);
    p.portrait.fillRoundedRect(-130, -210, 260, 230, 12);
    p.portrait.lineStyle(4, 0x000000, 0.4);
    p.portrait.strokeRoundedRect(-130, -210, 260, 230, 12);

    p.portraitName.setText(c.name.toUpperCase());
    p.nameText.setText(c.name);
    p.tagText.setText(c.tagline);

    if (s.confirmed) {
      p.status.setText('✓ READY');
      p.status.setColor('#66ff88');
      p.frame.clear();
      p.frame.fillStyle(0x000000, 0.45);
      p.frame.fillRoundedRect(-p.w / 2, -p.h / 2, p.w, p.h, 18);
      p.frame.lineStyle(7, 0x66ff88, 1);
      p.frame.strokeRoundedRect(-p.w / 2, -p.h / 2, p.w, p.h, 18);
    } else {
      p.status.setText('select…');
      p.status.setColor('#ffeecc');
      p.frame.clear();
      p.frame.fillStyle(0x000000, 0.45);
      p.frame.fillRoundedRect(-p.w / 2, -p.h / 2, p.w, p.h, 18);
      p.frame.lineStyle(5, p.accent, 1);
      p.frame.strokeRoundedRect(-p.w / 2, -p.h / 2, p.w, p.h, 18);
    }
  }

  startFight() {
    const p1 = characterOrder[this.sel.p1.index];
    const p2 = characterOrder[this.sel.p2.index];
    this.cameras.main.fadeOut(350, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start(SCENES.FIGHT, { p1, p2 });
    });
  }
}
