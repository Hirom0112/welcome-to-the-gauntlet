import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import colyseus from 'colyseus'; // CJS — default import, then destructure
import wsTransport from '@colyseus/ws-transport';
import { GauntletRoom } from './rooms/GauntletRoom.js';

const { Server } = colyseus;
const { WebSocketTransport } = wsTransport;

// One service does both jobs:
//   1. serves the built Vite client (`dist/`) as static files, and
//   2. runs the Colyseus websocket rooms on the SAME origin.
// Colyseus intercepts `/matchmake/*` at the HTTP layer; everything else falls
// through to Express, so the SPA and the game server share one URL/port. That's
// why the browser can just matchmake against `wss://<this-host>` with no CORS
// and no second deployment.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT) || 2567;

const app = express();
app.use(express.static(DIST));
app.get('/healthz', (_req, res) => res.json({ ok: true, ts: Date.now() }));
// SPA fallback for client-side routes (Colyseus already grabbed /matchmake).
app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')));

const server = http.createServer(app);
const gameServer = new Server({ transport: new WebSocketTransport({ server }) });

// Players holding the same lobby code land in the same room.
gameServer.define('gauntlet', GauntletRoom).filterBy(['code']);

gameServer.listen(PORT).then(() => {
  console.log(`⚔️  Welcome to the Gauntlet — server live on :${PORT}`);
});
