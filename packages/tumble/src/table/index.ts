/** A whole dice table on one page: the picture, the chips, the camera and the sounds. For the games on the site and in Crime or Die. */
export { CHIP, type Chip, createChips, type Spot } from "./chips";
export type { Mover, TableLook } from "./draw";
export {
  type Box,
  type Cell,
  createDicePlay,
  type DiceView,
  type Hud,
  type Play,
  type PlayOptions,
  type Roll,
  type Sent,
} from "./play";
