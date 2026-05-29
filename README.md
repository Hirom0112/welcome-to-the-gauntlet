<div align="center">

# ⚔️ Welcome to the Gauntlet

### A browser fighting game with real-time online multiplayer — built in under 24 hours.

[![Play](https://img.shields.io/badge/▶_PLAY_NOW-ff5a1a?style=for-the-badge)](https://gauntlet-production-0f88.up.railway.app)
[![Stack](https://img.shields.io/badge/React_+_Phaser_+_Three.js_+_Colyseus-1a1a2e?style=for-the-badge)](#-tech-stack)
[![Built in](https://img.shields.io/badge/⏱_built_in-%3C24h-ffd24a?style=for-the-badge)](#-the-24-hour-story)

*A 2-button Mortal-Kombat-style brawler starring two very specific gentlemen, a volcano, and a fleet of hamsters in race cars.*

</div>

---

## 🎮 What it is

**Welcome to the Gauntlet** is a complete, polished 2D fighting game that runs entirely in the browser — cinematic intro, character select, juicy combat, signature supers, win celebrations, and **online 1v1 over a session code**. No installs, no plugins. Open a URL, share a 4-letter code with a friend, and throw down.

Two fighters, hand-built from real people:

| | Fighter | Identity | Super |
|---|---|---|---|
| 🥊 | **Jon "Squeaks"** — the Blond Bruiser | Roblox-rich gym bro · squeaky sneakers · flowing Hemsworth hair | **HIGH-T HULKOUT** — bulks up Broly-style for 1.5× damage |
| 🏀 | **Jevic "Coach"** | The coach who coaches you to death · whistle · *"Good is the enemy of great"* | **ALLEY-OOP SLAM** — leaps off-screen and posterizes you |

---

## ✨ Features

- **Real-time online multiplayer** — host-authoritative netcode over [Colyseus](https://colyseus.io) WebSocket rooms, matched by a shareable 4-character code. One service serves both the game and the rooms (same origin, zero CORS).
- **Deep 2-button combat** — stand / crouch / air stances, light & heavy normals (tap vs. double-tap), uppercut launchers, sweeps, juggles, throws, blocking with high/low/overhead mixups, super meter, and per-character identity (speed vs. armor).
- **Game feel that lands** — **hitstop** freeze-frames scaled by hit weight, weight-tuned screen shake, hit sparks, slash arcs, combo counter, and an **announcer** (synthesized + real VO).
- **Best-of-3 matches** with round pips and a full reset between rounds.
- **A cinematic cold open** — a pre-rendered hero video with an R3F/Three.js fallback (bloom, embers, GSAP-timed camera).
- **Signature win celebrations** — Jon rains Robux while a convoy of sunglasses-wearing hamster race cars does victory laps; Jevic busts out the glowstick dance flanked by a mini-Jevic mob.
- **AI-assisted art pipeline** — character sprites + animations generated via [PixelLab](https://pixellab.ai), sliced into packed sheets by a custom Python tool.

---

## 🧱 Tech stack

| Layer | Tech |
|---|---|
| **Shell / UI** | React 18 + Vite 6 (TypeScript) |
| **Game engine** | Phaser 3 (Arcade physics, data-driven move table & animation manifests) |
| **Cinematic intro** | React-Three-Fiber + Three.js + postprocessing (bloom/vignette), GSAP timeline |
| **Multiplayer** | Colyseus 0.15 (Node) + `colyseus.js` client, WebSocket transport |
| **Server** | Express (serves the built SPA) + Colyseus rooms on one port |
| **Deploy** | Railway (single Nixpacks service) |

### How the three runtimes coexist

```
index.html
  └─ React (App.tsx)            ← phase machine: intro → select → game
       ├─ IntroVideo / R3F      ← lazy-loaded cinematic hero
       ├─ CharacterSelect       ← lobby: pick fighter, host/join by code (Colyseus)
       └─ #game div  ──────────→ Phaser game (bootGame) boots on demand
                                    └─ FightScene reads the live NetClient for online play
```

Phaser is booted **into a div on demand** and torn down on exit; React owns the page lifecycle. The heavy Three.js intro is a lazy chunk that only loads if the pre-rendered MP4 is missing — it never enters the critical path.

---

## 🌐 The netcode (and an honest note)

This is a **host-authoritative relay**, not rollback:

1. Two players hold the same 4-char code → Colyseus matches them into one `GauntletRoom` (via `filterBy(['code'])`). First in is **host (P1)**, second is **guest (P2)**.
2. The **host** runs the full Phaser simulation for *both* fighters and broadcasts ~30 Hz snapshots (positions, animations, HP, meter, round state).
3. The **guest** renders those snapshots and ships its held-input back; the host feeds that input into P2 through the same synthetic-controls seam the AI bot uses.

Why this shape? The combat sim is timer/tween-driven and non-deterministic, so true rollback would mean a from-scratch deterministic rewrite. For a same-region 1v1 built in a day, host-authoritative relay is the honest, shippable choice — the server stays dumb (assign seats, match by code, relay three message types) and there's no second deployment. Rollback is the natural next step.

---

## 🚀 Play

> **▶ Live: https://gauntlet-production-0f88.up.railway.app**

**Online:** on the character-select screen, click **HOST** to get a code, share it, and have your friend type it into **JOIN**. You drop straight into a synced match.
**Solo:** **FIGHT THE CPU** (a real footsie/anti-air/combo AI) or **WATCH CPU v CPU**.

### Controls

| Action | Keys |
|---|---|
| Move / Jump / Duck | `WASD` or arrow keys |
| Punch / Kick | `J` / `K` |
| Throw | `J` + `K` |
| Uppercut / Sweep | `Duck` + `J` / `Duck` + `K` |
| Special / Super (at full meter) | `L` |
| Block | `Space` |
| Fast jab | double-tap `J` |

---

## 🛠️ Run it locally

> Requires Node 20+.

```bash
npm install

# Terminal 1 — the game server (Colyseus rooms + serves a build)
npm run build && npm start          # → http://localhost:2567

# …or for hot-reloading client dev (online needs the server too):
npm run dev                         # → http://localhost:5173
# point the client at the server with VITE_GAME_SERVER=ws://localhost:2567
```

For production, `npm start` runs `server/index.js`, which serves the built `dist/` **and** the Colyseus rooms on a single port (`$PORT`, default `2567`). The browser matchmakes against the same origin automatically.

---

## ☁️ Deploy (Railway)

One service does everything. Railway's Nixpacks builder runs `npm install` → `npm run build` → `npm start`.

```bash
railway up          # build & deploy
railway domain      # generate a public URL
```

`railway.json` pins the start command and a `/healthz` healthcheck. No env vars are required — the client derives the server endpoint from `window.location`.

---

## 📁 Project layout

```
src/
  App.tsx                 phase machine + Phaser boot/teardown
  game.js                 Phaser config
  config/                 combat tuning (constants), characters, audio
  entities/               Fighter base + Jon/Jevic subclasses, bot AI
  scenes/                 Boot, Title, CharacterSelect, Fight, Win
  net/                    NetClient (Colyseus wrapper) + session singleton
  select/                 React character-select & lobby, Play-Again
  intro/                  hybrid cinematic (video / R3F)
server/
  index.js                Express + Colyseus on one port
  rooms/GauntletRoom.js   2-seat, code-matched relay room
scripts/                  PixelLab sprite-sheet slicer
public/assets/            sprites, audio, backgrounds, fonts
```

---

## ⏱️ The 24-hour story

Everything here — the engine, two fully-animated characters with distinct movesets and supers, a cinematic intro, an announcer, hitstop and game-feel polish, best-of-3, *and* working online multiplayer — was built in a single sub-24-hour sprint. The art was generated and iterated with AI tooling (PixelLab) and hand-composited; the combat, netcode, and presentation were written from scratch.

<div align="center">

**Good is the enemy of great.** 🏀

</div>
