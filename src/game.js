import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, SCENES } from './config/constants.js';

import BootScene from './scenes/BootScene.js';
import TitleScene from './scenes/TitleScene.js';
import CharacterSelectScene from './scenes/CharacterSelectScene.js';
import FightScene from './scenes/FightScene.js';
import WinScene from './scenes/WinScene.js';

// Boot the Phaser fighting game into the element with id `parent`.
// Called on demand by the React landing page once the cinematic intro finishes.
// `opts.p1` / `opts.p2` (from the React character-select) make BootScene hand
// off straight into the fight, skipping the in-game Title/Select screens.
export function bootGame(parent = 'game', opts = {}) {
  const config = {
    type: Phaser.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    parent,
    backgroundColor: '#0a0a0f',
    pixelArt: true, // crisp upscaling for the pixel-art fighters
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { y: 1400 }, debug: false },
    },
    // Scene order: Boot generates placeholder art, then hands off (Title, or
    // straight to Fight when React already picked the fighters).
    scene: [BootScene, TitleScene, CharacterSelectScene, FightScene, WinScene],
  };

  const game = new Phaser.Game(config);
  window.GAME = game; // handy for console debugging during the hackathon

  // Picks from React select → BootScene reads these and jumps to the fight.
  if (opts.p1 && opts.p2)
    game.registry.set('picks', {
      p1: opts.p1, p2: opts.p2,
      cpu: !!opts.cpu, cpuP1: !!opts.cpuP1,
      online: !!opts.online, seat: opts.seat || null,
    });

  // Dev-only scene jump: open with #select / #fight / #win / #botfight to skip ahead.
  game.events.once('ready', () => {
    const hash = window.location.hash.replace('#', '');
    if (!hash) return;
    const jump = () => {
      if (hash === 'select') game.scene.start(SCENES.SELECT);
      else if (hash === 'fight') game.scene.start(SCENES.FIGHT, { p1: 'jon', p2: 'jevic' });
      else if (hash === 'botfight') game.scene.start(SCENES.FIGHT, { p1: 'jon', p2: 'jevic', cpuP1: true, cpuP2: true });
      else if (hash === 'win') game.scene.start(SCENES.WIN, { winnerKey: 'jon' });
    };
    game.scene.getScene(SCENES.BOOT).events.once('shutdown', jump);
  });

  return game;
}
