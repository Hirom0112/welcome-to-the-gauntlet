// Pack a PixelLab character's per-animation frames (one direction) into a single
// Phaser-ready spritesheet + manifest.
//
//   node scripts/pack-fighter.mjs <charId> <outKey> [dir=east]
//
// Output (consumed by BootScene + Fighter.js):
//   public/assets/sprites/<outKey>/anim/<outKey>.png    uniform 384px-cell grid
//   public/assets/sprites/<outKey>/anim/<outKey>.json   manifest
//
// Manifest shape:
//   { cell:384, footY:360, cols:8, charW, charH,
//     anims: { idle:{start,count,fps,loop}, walk:{...}, ... } }
//
// Alignment: per animation, frame 0's foot line is mapped to (centerX, footY);
// the SAME offset is applied to every frame in that animation, so within-animation
// motion (jump rise, lunge) is preserved while baselines line up across animations.
//
// Requires: `sharp` (npm i -D sharp) OR falls back to ImageMagick `convert` if present.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CELL = 384;
const FOOT_Y = 360;
const COLS = 8;

// template id (PixelLab) -> short game anim name + playback
const ANIM_META = {
  idle:   { fps: 8,  loop: true },
  walk:   { fps: 12, loop: true },
  jab:    { fps: 18, loop: false },
  kick:   { fps: 16, loop: false },
  crouch: { fps: 10, loop: false },
  jump:   { fps: 12, loop: false },
  hit:    { fps: 16, loop: false },
  ko:     { fps: 11, loop: false },
  special:{ fps: 14, loop: false },
  taunt:  { fps: 12, loop: false },
  victory:{ fps: 10, loop: false },
};
// PixelLab animation folder/name -> our short name (animation_name we passed usually IS the short name)
const NAME_ALIASES = {
  'fight-stance-idle-8-frames': 'idle', 'breathing-idle': 'idle',
  walking: 'walk', walk: 'walk',
  'lead-jab': 'jab', 'cross-punch': 'jab',
  'roundhouse-kick': 'kick', 'high-kick': 'kick',
  crouching: 'crouch',
  'jumping-1': 'jump', 'jumping-2': 'jump',
  'taking-punch': 'hit',
  'falling-back-death': 'ko',
  'throw-object': 'special',
};

const [, , charId, outKey, dirArg] = process.argv;
const DIR = dirArg || 'east';
if (!charId || !outKey) { console.error('usage: pack-fighter.mjs <charId> <outKey> [dir]'); process.exit(1); }

const tmp = `/tmp/plpack_${outKey}`;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const zip = `${tmp}/dl.zip`;
console.log('downloading character', charId);
execSync(`curl --fail -sL "https://api.pixellab.ai/mcp/characters/${charId}/download" -o "${zip}"`);
execSync(`cd ${tmp} && unzip -oq dl.zip`);

// discover all PNG frames
const pngs = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.toLowerCase().endsWith('.png')) pngs.push(p); } };
walk(tmp);

// group by animation, for the chosen direction. PixelLab layout is typically
// .../animations/<animName>/<direction>/<frame>.png  (frame index in filename).
// Be liberal: match direction as a path segment; infer animName from the segment
// just above the direction (or two above).
const groups = {}; // short name -> [{file, idx}]
for (const f of pngs) {
  const parts = f.replace(tmp + '/', '').split('/');
  const di = parts.findIndex((s) => s === DIR);
  if (di < 0) continue; // not this direction (rotations/<dir>.png also matches but is excluded below)
  if (parts.includes('rotations')) continue;
  const rawName = parts[di - 1] || 'unknown';
  const short = NAME_ALIASES[rawName] || rawName;
  const m = parts[parts.length - 1].match(/(\d+)/);
  const idx = m ? parseInt(m[1], 10) : 0;
  (groups[short] ||= []).push({ file: f, idx });
}
for (const k of Object.keys(groups)) groups[k].sort((a, b) => a.idx - b.idx);

console.log('discovered animations:', Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])));
if (!Object.keys(groups).length) {
  console.error('NO FRAMES MATCHED — inspect layout:');
  console.error(pngs.map((p) => p.replace(tmp + '/', '')).slice(0, 40).join('\n'));
  process.exit(2);
}

const sharp = (await import('sharp')).default;

// helper: content bbox (alpha>10) of a PNG
async function bbox(file) {
  const img = sharp(file);
  const { width, height } = await img.metadata();
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minx = width, miny = height, maxx = -1, maxy = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * info.channels + 3] > 10) {
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
  return { width, height, minx, miny, maxx, maxy };
}

// order anims deterministically (idle/walk first), pack into a grid
const order = ['idle', 'walk', 'jab', 'kick', 'crouch', 'jump', 'hit', 'ko', 'special', 'taunt', 'victory']
  .filter((n) => groups[n]).concat(Object.keys(groups).filter((n) => !ANIM_META[n]));

const cells = []; // {file, dx, dy}
const anims = {};
let charW = 0, charH = 0;
let cursor = 0;
for (const name of order) {
  const frames = groups[name];
  const b0 = await bbox(frames[0].file); // frame-0 alignment reference
  const cx0 = (b0.minx + b0.maxx) / 2;
  const foot0 = b0.maxy;
  const dx = Math.round(CELL / 2 - cx0);
  const dy = Math.round(FOOT_Y - foot0);
  if (name === 'idle') { charW = b0.maxx - b0.minx; charH = b0.maxy - b0.miny; }
  for (const fr of frames) cells.push({ file: fr.file, dx, dy });
  anims[name] = { start: cursor, count: frames.length, fps: (ANIM_META[name] || {}).fps || 10, loop: !!(ANIM_META[name] || {}).loop };
  cursor += frames.length;
}
if (!charH) { const b = await bbox(cells[0].file); charW = b.maxx - b.minx; charH = b.maxy - b.miny; }

const rows = Math.ceil(cells.length / COLS);
const sheetW = COLS * CELL, sheetH = rows * CELL;
console.log(`packing ${cells.length} frames -> ${sheetW}x${sheetH} (${COLS}x${rows} of ${CELL}px)`);

// build composite ops: each frame, offset by (dx,dy), placed at its grid cell
const composites = [];
for (let i = 0; i < cells.length; i++) {
  const c = cells[i];
  const gx = (i % COLS) * CELL, gy = Math.floor(i / COLS) * CELL;
  // extend the frame into a CELL canvas at (dx,dy) then position in grid
  const buf = await sharp(c.file)
    .ensureAlpha()
    .extend({ top: Math.max(0, c.dy), left: Math.max(0, c.dx), bottom: 0, right: 0, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extract({ left: Math.max(0, -c.dx), top: Math.max(0, -c.dy), width: CELL, height: CELL })
    .png().toBuffer()
    .catch(async () => {
      // frame smaller/larger than CELL after offset — fit onto exact CELL canvas
      return sharp({ create: { width: CELL, height: CELL, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: await sharp(c.file).png().toBuffer(), left: c.dx, top: c.dy }]).png().toBuffer();
    });
  composites.push({ input: buf, left: gx, top: gy });
}

const outDir = `public/assets/sprites/${outKey}/anim`;
fs.mkdirSync(outDir, { recursive: true });
await sharp({ create: { width: sheetW, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(composites).png().toFile(`${outDir}/${outKey}.png`);

const manifest = { cell: CELL, footY: FOOT_Y, cols: COLS, charW: Math.round(charW), charH: Math.round(charH), anims };
fs.writeFileSync(`${outDir}/${outKey}.json`, JSON.stringify(manifest, null, 2));
console.log('wrote', `${outDir}/${outKey}.png`, 'and', `${outDir}/${outKey}.json`);
console.log('manifest:', JSON.stringify(manifest));
