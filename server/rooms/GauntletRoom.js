import colyseus from 'colyseus'; // CJS module — import default, then destructure
const { Room } = colyseus;

// GauntletRoom — a 2-seat, code-matched relay room for online 1v1.
//
// Netcode model: HOST-AUTHORITATIVE relay (not rollback). The host client runs
// the full Phaser simulation for BOTH fighters and broadcasts ~30Hz snapshots;
// the guest sends its held-input each frame and renders the host's snapshots.
// The server itself stays dumb: it assigns seats, matches players by a 4-char
// code (via `filterBy(['code'])`), and relays three message types between the
// two peers. This keeps the deterministic-simulation problem off the server and
// is the realistic shape for a fast-built browser fighter (see README).
export class GauntletRoom extends Room {
  maxClients = 2;

  onCreate(options) {
    this.setMetadata({ code: options.code || '----' });
    this.seats = {}; // sessionId -> 'host' | 'guest'
    this.chars = {}; // seat -> character key

    // Pure relay: forward each peer message to the OTHER client untouched.
    const relay = (type) =>
      this.onMessage(type, (client, payload) =>
        this.broadcast(type, payload, { except: client })
      );
    relay('snapshot'); // host -> guest: authoritative fighter/HUD state
    relay('input'); // guest -> host: held-input for the guest's fighter
    relay('event'); // host -> guest: announcements / round / KO / super cues
  }

  onJoin(client, options) {
    const isHost = Object.keys(this.seats).length === 0;
    const seat = isHost ? 'host' : 'guest';
    this.seats[client.sessionId] = seat;
    this.chars[seat] = options.char || (isHost ? 'jon' : 'jevic');

    // Second player completes the match — tell each client its seat + both
    // fighters (host = p1, guest = p2). A short delay guarantees both peers
    // have attached their onMessage handlers before "start" fires.
    if (Object.keys(this.seats).length === 2) {
      this.lock();
      this.clock.setTimeout(() => {
        for (const c of this.clients) {
          c.send('start', {
            seat: this.seats[c.sessionId],
            p1: this.chars.host,
            p2: this.chars.guest,
          });
        }
      }, 250);
    }
  }

  onLeave(client) {
    const seat = this.seats[client.sessionId];
    delete this.seats[client.sessionId];
    // A drop ends the match for the remaining player.
    this.broadcast('opponent_left', { seat });
  }
}
