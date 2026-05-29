// Tiny module-level holder for the active online session, so the React lobby
// (CharacterSelect) can hand the live NetClient off to the Phaser FightScene
// without threading a non-serializable object through the game registry.
let session = null;

export function setNetSession(s) { session = s; }
export function getNetSession() { return session; }
export function clearNetSession() {
  if (session) session.leave();
  session = null;
}
