/** Dice under a dome: shaken, hidden, and shown one by one. */
export { createDome, type DomeLook, type DomeScene } from "./draw";
export {
  createDomePlay,
  type DomeHands,
  type DomeHud,
  type DomePlay,
  type DomePlayOptions,
  type DomeView,
  domeRing,
  LOST,
} from "./play";
export { OPEN, planOf, RIM, sees, turnedAt } from "./reveal";
export { type Body, createShaker, INSIDE, type Rattle, tangled } from "./shaker";
export {
  type Bump,
  createDomeShow,
  type DomeDie,
  type DomeHeard,
  type DomeShow,
  OUTSIDE,
  TABLE_TOP,
} from "./show";
export { bumpOf, DOME_VOICES, DOMES, type Dome, type DomeVoice, rattleOf } from "./sound";
