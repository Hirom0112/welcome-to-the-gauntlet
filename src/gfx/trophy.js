import Phaser from 'phaser';

// Draws a placeholder gold trophy (the Gauntlet Cup) as a container of shapes
// centered at (x, y). `scale` sizes it. Returns the container so callers can
// tween it (spin, bob, scale-in on the win screen).
// TODO: replace with real Gauntlet Cup art (swap container contents for an image).
export function buildTrophy(scene, x, y, scale = 1) {
  const c = scene.add.container(x, y);
  const gold = 0xffd24a;
  const goldDark = 0xc8961e;

  const g = scene.add.graphics();

  // base
  g.fillStyle(goldDark, 1);
  g.fillRect(-26, 56, 52, 14);
  g.fillStyle(gold, 1);
  g.fillRect(-18, 40, 36, 18);

  // stem
  g.fillStyle(goldDark, 1);
  g.fillRect(-6, 18, 12, 26);

  // cup bowl
  g.fillStyle(gold, 1);
  g.beginPath();
  g.moveTo(-34, -34);
  g.lineTo(34, -34);
  g.lineTo(22, 18);
  g.lineTo(-22, 18);
  g.closePath();
  g.fillPath();

  // rim highlight
  g.fillStyle(0xfff2b0, 1);
  g.fillRect(-34, -38, 68, 8);

  // handles
  g.lineStyle(7, gold, 1);
  g.beginPath();
  g.arc(-40, -16, 18, Phaser.Math.DegToRad(300), Phaser.Math.DegToRad(60), false);
  g.strokePath();
  g.beginPath();
  g.arc(40, -16, 18, Phaser.Math.DegToRad(120), Phaser.Math.DegToRad(240), false);
  g.strokePath();

  c.add(g);
  c.setScale(scale);
  return c;
}
