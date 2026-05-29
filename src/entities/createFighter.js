import Fighter from './Fighter.js';
import JonFighter from './JonFighter.js';
import JevicFighter from './JevicFighter.js';

// Map character key -> Fighter subclass. New characters register here.
const FIGHTER_CLASSES = {
  jon: JonFighter,
  jevic: JevicFighter,
};

export function createFighter(scene, x, charConfig, controls, facing) {
  const Cls = FIGHTER_CLASSES[charConfig.key] || Fighter;
  return new Cls(scene, x, charConfig, controls, facing);
}
