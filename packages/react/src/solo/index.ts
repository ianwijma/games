/**
 * For games of short rounds that somebody plays alone: records, a round of today, goals, and a shelf to fill. Not in the index of
 * this package, so other games do not load its styles.
 */
export { createKept, isCount, type Kept, wantsCalm } from "./kept";
export {
  Bar,
  type ShelfPart,
  type ShelfPictures,
  SoloGoals,
  SoloMenu,
  SoloNext,
  SoloShelf,
  SoloTop,
  SoloWon,
} from "./parts";
export {
  big,
  dayOf,
  doneGoals,
  type Goal,
  nextAfter,
  openGoals,
  type Prize,
  seedOf,
  wonBetween,
} from "./progress";
