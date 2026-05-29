#!/usr/bin/env python3
"""Pack a PixelLab character's per-animation frames (one direction) into a single
Phaser-ready spritesheet + manifest.

    python3 scripts/pack_fighter.py <charId> <outKey> [dir=east]

Output (consumed by BootScene + Fighter.js):
    public/assets/sprites/<outKey>/anim/<outKey>.png    uniform 384px-cell grid
    public/assets/sprites/<outKey>/anim/<outKey>.json   manifest

Alignment: per animation, frame 0's foot line maps to (centerX, FOOT_Y); the SAME
offset applies to every frame in that animation, so within-animation motion (jump
rise, lunge) is preserved while baselines line up across animations.
"""
import sys, os, re, json, subprocess, glob
from PIL import Image

CELL = 384
FOOT_Y = 360
COLS = 8

ANIM_META = {
    'idle':    {'fps': 8,  'loop': True},
    'walk':    {'fps': 12, 'loop': True},
    'jab':     {'fps': 15, 'loop': False},
    'kick':    {'fps': 14, 'loop': False},
    'crouch':  {'fps': 10, 'loop': False},
    'jump':    {'fps': 12, 'loop': False},
    'hit':     {'fps': 16, 'loop': False},
    'ko':      {'fps': 11, 'loop': False},
    'special': {'fps': 14, 'loop': False},
    'taunt':   {'fps': 12, 'loop': False},
    'victory': {'fps': 10, 'loop': False},
    'block':   {'fps': 10, 'loop': True},
    'uppercut':{'fps': 16, 'loop': False},
    'sweep':   {'fps': 16, 'loop': False},
}
# v3 folders are slugified action_descriptions (+hash), e.g.
# "idle_fighting_stance_fists_up_subtle_breathing_bob-0289807b". Map by keyword,
# checked in priority order (first hit wins).
KEYWORDS = [
    ('idle', 'idle'), ('walk', 'walk'),
    ('roundhouse', 'kick'),
    # uppercut's action-slug truncates before the word "uppercut" → match its
    # distinctive earlier tokens (and keep these BEFORE 'crouch', which the slug
    # also contains via "crouching").
    ('uppercut', 'uppercut'), ('exploding', 'uppercut'), ('upward', 'uppercut'), ('rising', 'uppercut'),
    ('sweep', 'sweep'), ('block', 'block'), ('guard', 'block'),
    ('kick', 'kick'),
    ('jab', 'jab'),
    ('crouch', 'crouch'),
    ('jump', 'jump'),
    ('recoil', 'hit'), ('taking_a_punch', 'hit'), ('punch_to_the_face', 'hit'),
    ('knocked', 'ko'), ('falling_over', 'ko'), ('collaps', 'ko'),
    ('throw', 'special'), ('whistle', 'special'),
    ('taunt', 'taunt'), ('flex', 'taunt'),
    ('victory', 'victory'), ('celebrat', 'victory'),
]

def to_short(folder):
    f = folder.lower()
    for kw, short in KEYWORDS:
        if kw in f:
            return short
    return folder.split('-')[0]  # fallback: leading slug
ORDER = ['idle', 'walk', 'jab', 'kick', 'crouch', 'jump', 'hit', 'ko', 'special', 'taunt', 'victory', 'block', 'uppercut', 'sweep']


def alpha_bbox(im, thr=10):
    a = im.split()[3]
    bb = a.point(lambda v: 255 if v > thr else 0).getbbox()
    return bb  # (minx, miny, maxx, maxy) or None


def main():
    if len(sys.argv) < 3:
        print('usage: pack_fighter.py <charId> <outKey> [dir] [--local <unzippedDir>]'); sys.exit(1)
    char_id, out_key = sys.argv[1], sys.argv[2]
    args = sys.argv[3:]
    local = None
    if '--local' in args:
        local = args[args.index('--local') + 1]
        args = [a for i, a in enumerate(args) if a != '--local' and (i == 0 or args[i - 1] != '--local')]
    direction = args[0] if args and not args[0].startswith('--') else 'east'

    if local:
        tmp = local  # use an already-unzipped export (skip the locked download)
        print('using local export at', tmp)
    else:
        tmp = f'/tmp/plpack_{out_key}'
        subprocess.run(['rm', '-rf', tmp], check=False)
        os.makedirs(tmp, exist_ok=True)
        zip_path = f'{tmp}/dl.zip'
        print('downloading', char_id)
        subprocess.run(['curl', '--fail', '-sL',
                        f'https://api.pixellab.ai/mcp/characters/{char_id}/download',
                        '-o', zip_path], check=True)
        subprocess.run(['unzip', '-oq', zip_path, '-d', tmp], check=True)

    pngs = [p for p in glob.glob(f'{tmp}/**/*.png', recursive=True)]
    groups = {}
    chosen = {}  # short -> folder we locked onto (dedupe duplicate anims, e.g. two 'walk's)
    for f in pngs:
        parts = f[len(tmp) + 1:].split('/')
        if 'rotations' in parts:
            continue
        if direction not in parts:
            continue
        di = parts.index(direction)
        raw = parts[di - 1] if di > 0 else 'unknown'
        short = to_short(raw)
        # if two different folders map to the same anim (duplicate generations),
        # keep only the first one so we don't concatenate them into one long loop.
        if short in chosen and chosen[short] != raw:
            continue
        chosen[short] = raw
        m = re.search(r'(\d+)', parts[-1])
        idx = int(m.group(1)) if m else 0
        groups.setdefault(short, []).append((idx, f))
    for k in groups:
        groups[k].sort()

    print('discovered:', {k: len(v) for k, v in groups.items()})
    if not groups:
        print('NO FRAMES MATCHED. layout sample:')
        print('\n'.join(p[len(tmp) + 1:] for p in pngs[:40]))
        sys.exit(2)

    order = [n for n in ORDER if n in groups] + [n for n in groups if n not in ANIM_META]

    cells = []  # (Image, dx, dy)
    anims = {}
    char_w = char_h = 0
    cursor = 0
    for name in order:
        frames = groups[name]
        f0 = Image.open(frames[0][1]).convert('RGBA')
        bb = alpha_bbox(f0)
        if bb is None:
            bb = (0, 0, f0.width, f0.height)
        cx0 = (bb[0] + bb[2]) / 2
        foot0 = bb[3]
        dx = round(CELL / 2 - cx0)
        dy = round(FOOT_Y - foot0)
        if name == 'idle':
            char_w, char_h = bb[2] - bb[0], bb[3] - bb[1]
        for _, fp in frames:
            cells.append((Image.open(fp).convert('RGBA'), dx, dy))
        anims[name] = {'start': cursor, 'count': len(frames),
                       'fps': ANIM_META.get(name, {}).get('fps', 10),
                       'loop': ANIM_META.get(name, {}).get('loop', False)}
        cursor += len(frames)
    if not char_h:
        im0, _, _ = cells[0]
        bb = alpha_bbox(im0) or (0, 0, im0.width, im0.height)
        char_w, char_h = bb[2] - bb[0], bb[3] - bb[1]

    rows = (len(cells) + COLS - 1) // COLS
    sheet = Image.new('RGBA', (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    maxdim = 0
    for i, (im, dx, dy) in enumerate(cells):
        maxdim = max(maxdim, im.width, im.height)
        cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
        cell.paste(im, (dx, dy), im)
        gx, gy = (i % COLS) * CELL, (i // COLS) * CELL
        sheet.paste(cell, (gx, gy), cell)

    out_dir = f'public/assets/sprites/{out_key}/anim'
    os.makedirs(out_dir, exist_ok=True)
    sheet.save(f'{out_dir}/{out_key}.png')
    manifest = {'cell': CELL, 'footY': FOOT_Y, 'cols': COLS,
                'charW': round(char_w), 'charH': round(char_h), 'anims': anims}
    with open(f'{out_dir}/{out_key}.json', 'w') as fh:
        json.dump(manifest, fh, indent=2)
    print(f'max source frame dim = {maxdim} (cell={CELL}{"  WARNING: exceeds cell!" if maxdim > CELL else " ok"})')
    print('wrote', f'{out_dir}/{out_key}.png', 'and .json')
    print('manifest:', json.dumps(manifest))


if __name__ == '__main__':
    main()
