# Asset swap-in guide

Everything in v1 is drawn programmatically (colored boxes, gradient volcano,
SVG-ish trophy). This doc is the contract for dropping in **real art** later.
No code restructuring needed — just files + a couple of one-line changes.

## Folder layout

```
public/assets/
  sprites/jon/        <- Jon sprite sheet(s)
  sprites/jevic/    <- Jevic sprite sheet(s)
  bg/                 <- volcano background art
  audio/              <- sfx + music
```

(`public/` is served at the site root, so a file at
`public/assets/sprites/jon/jon.png` loads as `assets/sprites/jon/jon.png`.)

## Character sprite sheets

- **128×128 px per frame**, transparent background, horizontal strip.
- **Minimum 8 frames**, in this order:
  1. `idle`
  2. `walk`
  3. `jump`
  4. `light_attack`
  5. `heavy_attack`
  6. `hit`
  7. `ko`
  8. `super_form`
- Jon also needs a **"buffed Jon" alt sheet** (used during High-T Hulkout).
- **Jevic "Coach"** uses extra pose frames beyond the base 8:
  `jevic_whistle` (Summon the Team), `jevic_dunk` (Alley-Oop catch/slam),
  `jevic_flex` (Pep Talk / victory). Plus a **`mini_jevic.png` at 32×32**
  (chibi) for the Summon-the-Team swarm. Drawing them in disables the whistle
  overlay automatically (same as Jon's hair) once `spriteSheet` is set.

### Wiring a real sheet in (2 steps)

1. **Load it** in `src/scenes/BootScene.js` → `preload()`:
   ```js
   this.load.spritesheet('jon_sheet', 'assets/sprites/jon/jon.png',
     { frameWidth: 128, frameHeight: 128 });
   ```
2. **Point the character at it** in `src/config/characters.js`:
   ```js
   jon: { ..., spriteSheet: 'jon_sheet' }
   ```

Then in `src/entities/Fighter.js`, swap the placeholder texture key
(`fighter_<key>`) for `cfg.spriteSheet` and register animations (idle/walk/etc.).
The combat logic, hitboxes, knockback, and supers stay exactly the same.

## Background art

One full-bleed image (1280×720 or larger) per arena. Load it in `BootScene`,
then replace the `buildVolcanoBackground()` call in `TitleScene`, `FightScene`,
and `WinScene` with `this.add.image(640, 360, 'arena_bg')`.

## Trophy / Gauntlet Cup

`src/gfx/trophy.js` draws a placeholder cup. Swap its container contents for
`this.add.image(0, 0, 'trophy')` — callers (Title, Win) keep tweening it as-is.

## Audio

Drop files in `public/assets/audio/`, then register keys in
`src/config/audio.js` (`SOUND_FILES` / `MUSIC_FILES`). They auto-load in
`BootScene`. All `playSound()` / `playMusic()` calls are already in place and
no-op until the matching file exists. Expected keys:

`hit_light`, `hit_heavy`, `super`, `ko`, `crowd`, `jump`, and music `fight_theme`.

## Editable-by-you content (no code needed)

`src/config/characters.js` holds names, taglines, hype phrases, signature
items, and super names/descriptions — edit those directly.
