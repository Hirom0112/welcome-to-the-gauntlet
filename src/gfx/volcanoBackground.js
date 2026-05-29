import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y } from '../config/constants.js';

// Draws a placeholder volcano arena straight to a Graphics object:
// orange/red gradient sky, dark volcano triangles, lava glow, ground.
// TODO: replace with real background art (a single full-bleed image).
//
// Returns { emberEmitter } so callers can stop/tweak the ember particles.
export function buildVolcanoBackground(scene, { withEmbers = true } = {}) {
  const g = scene.add.graphics();
  g.setDepth(-100);

  // --- sky gradient (banded fill, cheap) ---
  const bands = 40;
  const top = { r: 0x2a, g: 0x0a, b: 0x18 }; // deep purple-red
  const bot = { r: 0xff, g: 0x7a, b: 0x1a }; // hot orange
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const r = Math.round(top.r + (bot.r - top.r) * t);
    const gg = Math.round(top.g + (bot.g - top.g) * t);
    const b = Math.round(top.b + (bot.b - top.b) * t);
    const color = (r << 16) | (gg << 8) | b;
    g.fillStyle(color, 1);
    g.fillRect(0, (GAME_HEIGHT * i) / bands, GAME_WIDTH, GAME_HEIGHT / bands + 1);
  }

  // --- distant volcanoes (dark triangles with lava caps) ---
  const volcanoes = [
    { x: 180, w: 360, h: 300 },
    { x: 640, w: 520, h: 420 },
    { x: 1080, w: 420, h: 340 },
  ];
  for (const v of volcanoes) {
    const baseY = GROUND_Y + 10;
    const peakY = baseY - v.h;
    // mountain body
    g.fillStyle(0x1a0e12, 1);
    g.beginPath();
    g.moveTo(v.x - v.w / 2, baseY);
    g.lineTo(v.x, peakY);
    g.lineTo(v.x + v.w / 2, baseY);
    g.closePath();
    g.fillPath();
    // lava cap glow
    g.fillStyle(0xff5a1e, 0.95);
    g.beginPath();
    g.moveTo(v.x - v.w * 0.13, peakY + v.h * 0.16);
    g.lineTo(v.x, peakY);
    g.lineTo(v.x + v.w * 0.13, peakY + v.h * 0.16);
    g.closePath();
    g.fillPath();
    // lava drip down the peak
    g.fillStyle(0xff8a2e, 0.6);
    g.fillRect(v.x - 4, peakY + 4, 8, v.h * 0.4);
  }

  // --- ground ---
  g.fillStyle(0x140a0c, 1);
  g.fillRect(0, GROUND_Y, GAME_WIDTH, GAME_HEIGHT - GROUND_Y);
  // lava cracks along ground line
  g.fillStyle(0xff6a1e, 0.9);
  g.fillRect(0, GROUND_Y, GAME_WIDTH, 6);
  g.fillStyle(0xffd24a, 0.6);
  g.fillRect(0, GROUND_Y, GAME_WIDTH, 2);

  // --- rising ember particles ---
  let emberEmitter = null;
  if (withEmbers) {
    emberEmitter = scene.add.particles(0, 0, 'dot', {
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
    });
    emberEmitter.setDepth(-90);
  }

  return { emberEmitter };
}
