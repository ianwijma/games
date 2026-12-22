/**
 * Every refusal text of the rules, as constants. None holds a player's text, so the world-full
 * limit can take the longest of them as the width of a verdict (`limit.ts`).
 */
export const M = {
  notInRound: "You are not in this round.",
  unknownAction: "Unknown action",
  notATile: "That is not a tile.",
  notASlot: "That is not a slot.",
  notAnAmount: "That is not an amount.",
  unknownRecipe: "Unknown recipe.",
  queueChanged: "The queue changed.",
  tooFar: "Too far away.",
  inventoryFull: "Your inventory is full.",
  nothingToWorkOn: "Nothing to work on there.",
  queueFull: "The queue is full.",
  notEnoughItems: "Not enough items.",
  craftDone: "That craft is done. Make room for it.",
  makeRoom: "Make room first",
  nothingInSlot: "Nothing in that slot.",
  dayOver: "The day is over.",
  ownerOnly: "Only the owner can do that.",
  notABuilding: "That is not something you can build.",
  slotChanged: "That slot changed.",
  notAMinute: "That is not a day length.",
  cannotBuildThere: "You cannot build there.",
  needsOre: "A mine must cover some ore.",
  playerInTheWay: "Someone is standing there.",
  nothingToRemove: "There is nothing to remove there.",
  noRoomForBuilding: "Your inventory has no room for that.",
  meetQuotaFirst: "Meet the quota first.",
  makeRoomFirst: "Make room first.",
  nothingToGrab: "Nothing to grab.",
  oreNotUnder: "That ore is not under it.",
  notAMine: "That is not a mine.",
  nothingThere: "There is nothing there.",
  full: "The world is full for this version.",
  notAWait: "That is not an owner wait.",
  runOver: "This run is over.",
  waiting: "Waiting for the owner to go on.",
  charTaken: "That character is taken.",
  notAPlayer: "That is not a player.",
  notACharacter: "That is not a character.",
  alreadySeated: "That player is already in.",
} as const;

/** What the runtime says when a rule threw something that is not a `GameError`. */
export const RUNTIME_ERROR = "Something went wrong";

export const LONGEST_MESSAGE: string = [...Object.values(M), RUNTIME_ERROR].reduce((a, b) =>
  b.length > a.length ? b : a,
);
