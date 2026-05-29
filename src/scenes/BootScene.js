import Phaser from 'phaser';
import { SCENES } from '../config/constants.js';
import { characters } from '../config/characters.js';
import { registerSoundScene, SOUND_FILES, MUSIC_FILES } from '../config/audio.js';

// BootScene: generate placeholder textures programmatically and load any real
// assets that have been added. Then hand off to the Title screen.
export default class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  preload() {
    // Real fighter art (PixelLab). Per character: a cropped 3/4 "fight" texture
    // (set as `spriteSheet`) + a bust `portrait`. Keyed by character key.
    // When `animated` is on, also load the packed animation sheet (`<key>_anim`,
    // uniform 384px cells) + its manifest (`<key>_animdef`). The slicer
    // (scripts/pack-fighter) produces these; Fighter.js drives them by state.
    const SPRITE_CELL = 384; // must match the slicer's cell size
    for (const key of Object.keys(characters)) {
      const c = characters[key];
      if (c.spriteSheet) this.load.image(c.spriteSheet, `assets/sprites/${key}/${key}_fight.png`);
      if (c.portrait) this.load.image(c.portrait, `assets/sprites/${key}/portrait.png`);
      if (c.animated) {
        this.load.spritesheet(`${key}_anim`, `assets/sprites/${key}/anim/${key}.png`, {
          frameWidth: SPRITE_CELL,
          frameHeight: SPRITE_CELL,
        });
        this.load.json(`${key}_animdef`, `assets/sprites/${key}/anim/${key}.json`);
      }
    }

    // Animated lava-stage background (8-frame loop, 800x336 per frame).
    this.load.spritesheet('lava_stage', 'assets/bg/lava_stage.png', {
      frameWidth: 800,
      frameHeight: 336,
    });

    // Ornate fiery HUD frame (health bars + timer medallion).
    this.load.image('hud_frame', 'assets/bg/hud_frame.png');

    // Flaming basketball for Jevic's Alley-Oop Slam super.
    this.load.image('fire_basketball', 'assets/bg/fire_basketball.png');

    // Real hamster sprite (PixelLab) for Jon's "Release the Hamsters".
    this.load.image('hamster', 'assets/sprites/hamster.png');
    // Hamster-in-racecar sprite (PixelLab) — Jon's racers + win celebration.
    this.load.image('hamster_racer', 'assets/sprites/hamster_racer.png');
    // Buff "HIGH-T HULKOUT" Jon — static muscular sprite (fallback) used during his super.
    this.load.image('jon_hight', 'assets/sprites/jon/hight_east.png');
    // Animated muscular HIGH-T Jon skin (hot-swapped in by JonFighter.doSuper via
    // swapSkin) — same 384px packed-cell layout as the base fighters.
    this.load.spritesheet('jonhight_anim', 'assets/sprites/jonhight/anim/jonhight.png', { frameWidth: 384, frameHeight: 384 });
    this.load.json('jonhight_animdef', 'assets/sprites/jonhight/anim/jonhight.json');
    // Front-facing victory dance sheets (packed from the south direction).
    for (const k of ['jon', 'jevic']) {
      this.load.spritesheet(`${k}_victory`, `assets/sprites/${k}_vic/anim/${k}_vic.png`, { frameWidth: 384, frameHeight: 384 });
      this.load.json(`${k}_victory_def`, `assets/sprites/${k}_vic/anim/${k}_vic.json`);
    }

    for (const [key, file] of Object.entries(SOUND_FILES)) {
      this.load.audio(key, `assets/audio/${file}`);
    }
    for (const [key, file] of Object.entries(MUSIC_FILES)) {
      this.load.audio(key, `assets/audio/${file}`);
    }
  }

  create() {
    registerSoundScene(this);
    this.makePixel();
    this.makeParticleDot();
    this.makeFighterTextures();
    this.makeRobux();
    this.makeRaceCar();

    // React character-select passes picks via the game registry → go straight
    // to the fight. Otherwise fall through to the in-game Title screen.
    const picks = this.registry.get('picks');
    if (picks && picks.p1 && picks.p2) this.scene.start(SCENES.FIGHT, picks);
    else this.scene.start(SCENES.TITLE);
  }

  // Robux coin (Jon's "Robux Flex" taunt): the iconic gold hexagon with a
  // square hole, shaded to read as a 3D gold token.
  makeRobux() {
    const s = 36;
    const c = s / 2;
    const r = s / 2 - 1;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    const hex = (cx, cy, rad) => {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = Phaser.Math.DegToRad(i * 60); // flat top/bottom, points left/right
        pts.push(new Phaser.Math.Vector2(cx + rad * Math.cos(a), cy + rad * Math.sin(a)));
      }
      return pts;
    };
    g.fillStyle(0x9a6a06, 1); g.fillPoints(hex(c, c, r), true);            // dark rim
    g.fillStyle(0xffc83a, 1); g.fillPoints(hex(c, c, r - 2.5), true);      // gold body
    g.fillStyle(0xffe79a, 1); g.fillPoints(hex(c - 1.4, c - 1.6, r - 6), true); // top-left sheen
    g.fillStyle(0xf3b21f, 1); g.fillPoints(hex(c, c, r - 7.5), true);      // inner face
    // center square hole
    const sq = s * 0.3;
    g.fillStyle(0x8a5a08, 1); g.fillRoundedRect(c - sq / 2 - 1, c - sq / 2 - 1, sq + 2, sq + 2, 3); // bevel
    g.fillStyle(0x241803, 1); g.fillRoundedRect(c - sq / 2, c - sq / 2, sq, sq, 2);                 // hole
    g.generateTexture('robux', s, s);
    g.destroy();
  }

  // Little red race car (Jon's "Release the Hamsters" + win celebration). Drawn
  // facing RIGHT; the spawner flips the container for left travel. Body and wheel
  // are separate textures so the wheels can spin. Hamster rides in the cockpit.
  makeRaceCar() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    const W = 184;
    const H = 86;
    // --- body ---
    // rear wing
    g.fillStyle(0x111316, 1);
    g.fillRect(8, 24, 12, 30);
    g.fillRect(4, 20, 22, 7);
    // main wedge body (red), nose to the right
    g.fillStyle(0xd11f2a, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(18, 64),
        new Phaser.Math.Vector2(34, 40),
        new Phaser.Math.Vector2(70, 32),
        new Phaser.Math.Vector2(120, 34),
        new Phaser.Math.Vector2(176, 52),
        new Phaser.Math.Vector2(178, 64),
      ],
      true
    );
    // lighter nose highlight
    g.fillStyle(0xe8454f, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(120, 36),
        new Phaser.Math.Vector2(176, 52),
        new Phaser.Math.Vector2(150, 52),
      ],
      true
    );
    // cockpit well (where the hamster sits)
    g.fillStyle(0x2a0d0f, 1);
    g.fillRoundedRect(60, 30, 46, 16, 6);
    // yellow racing stripe + sidepod
    g.fillStyle(0xffd23a, 1);
    g.fillRect(22, 56, 150, 6);
    // number roundel
    g.fillStyle(0xffffff, 1);
    g.fillCircle(40, 50, 10);
    g.fillStyle(0xd11f2a, 1);
    g.fillCircle(40, 50, 5);
    // headlight
    g.fillStyle(0xfff3b0, 1);
    g.fillCircle(172, 56, 3);
    g.generateTexture('racecar_body', W, H);

    // --- wheel (spokes so spin reads) ---
    g.clear();
    const D = 46;
    const c = D / 2;
    g.fillStyle(0x14161a, 1);
    g.fillCircle(c, c, c); // tyre
    g.fillStyle(0x3a3f47, 1);
    g.fillCircle(c, c, c - 5); // rim
    g.lineStyle(2.5, 0xb9bfc8, 1);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      g.beginPath();
      g.moveTo(c, c);
      g.lineTo(c + Math.cos(a) * (c - 6), c + Math.sin(a) * (c - 6));
      g.strokePath();
    }
    g.fillStyle(0xd7dce3, 1);
    g.fillCircle(c, c, 5); // hub
    g.generateTexture('racecar_wheel', D, D);
    g.destroy();
  }

  // 1x1 white pixel — tinted/stretched for bars, flashes, glows.
  makePixel() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 1, 1);
    g.generateTexture('pixel', 1, 1);
    g.destroy();
  }

  // Small soft dot for particle effects (lava embers, super auras).
  makeParticleDot() {
    const size = 16;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff, 1);
    g.fillCircle(size / 2, size / 2, size / 2);
    g.generateTexture('dot', size, size);
    g.destroy();
  }

  // Placeholder fighter bodies: a colored rounded box per character.
  // TODO: replace with real sprite sheets — see characters.js spriteSheet.
  makeFighterTextures() {
    const W = 90;
    const H = 180;
    for (const key of Object.keys(characters)) {
      const c = characters[key];
      const g = this.make.graphics({ x: 0, y: 0, add: false });

      // body
      g.fillStyle(c.color, 1);
      g.fillRoundedRect(0, 0, W, H, 14);
      // darker outline
      g.lineStyle(4, 0x000000, 0.35);
      g.strokeRoundedRect(2, 2, W - 4, H - 4, 14);
      // a lighter "chest" panel so we can read facing direction
      g.fillStyle(0xffffff, 0.18);
      g.fillRoundedRect(W * 0.5, 18, W * 0.4, 60, 8);

      g.generateTexture(`fighter_${key}`, W, H);
      g.destroy();
    }
  }
}
