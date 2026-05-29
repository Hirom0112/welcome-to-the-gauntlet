import { Client } from 'colyseus.js';

// Resolve the game-server endpoint. In production the Colyseus rooms live on the
// SAME origin as the page (one Railway service serves both), so we derive a
// wss:// URL from window.location. Override locally with VITE_GAME_SERVER
// (e.g. ws://localhost:2567) when running the server separately from `vite dev`.
function endpoint() {
  const env = import.meta?.env?.VITE_GAME_SERVER;
  if (env) return env;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}`;
}

// Wraps a single Colyseus room. The lobby uses connect(); the FightScene uses
// on()/send() to exchange snapshots + inputs once the match starts.
export default class NetClient {
  constructor() {
    this.client = new Client(endpoint());
    this.room = null;
    this.h = {}; // event handlers: snapshot | input | event | left
    this.seat = null;
  }

  // Join (or create) the room for `code`, announcing which fighter is "mine".
  // Resolves with { seat, p1, p2 } once BOTH players are present and the server
  // fires "start". Rejects on connection error.
  connect(code, myChar) {
    return new Promise(async (resolve, reject) => {
      try {
        this.room = await this.client.joinOrCreate('gauntlet', { code, char: myChar });
      } catch (err) {
        return reject(err);
      }
      this.room.onMessage('start', (m) => {
        this.seat = m.seat;
        resolve({ seat: m.seat, p1: m.p1, p2: m.p2 });
      });
      this.room.onMessage('snapshot', (m) => this.h.snapshot && this.h.snapshot(m));
      this.room.onMessage('input', (m) => this.h.input && this.h.input(m));
      this.room.onMessage('event', (m) => this.h.event && this.h.event(m));
      this.room.onMessage('opponent_left', () => this.h.left && this.h.left());
      this.room.onError((_code, msg) => reject(new Error(msg || 'room error')));
      this.room.onLeave(() => this.h.left && this.h.left());
    });
  }

  on(type, cb) { this.h[type] = cb; }
  send(type, payload) { if (this.room) this.room.send(type, payload); }

  leave() {
    if (this.room) {
      try { this.room.leave(); } catch { /* already gone */ }
      this.room = null;
    }
  }
}
