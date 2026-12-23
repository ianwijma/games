/**
 * Smelters and crafters (spec 3A "Rules"): the slots of a machine, what each takes (`accepts`), the
 * cycle of one tick (`stepMachine`), its status, what an arm may put in, and the hand actions. Pure
 * and deterministic. Slot numbers: 0, 1 and 2 are the inputs, 3 the fuel, 4 the output.
 */
import { GameError, type PlayerId } from "@games/game";
import { addItem, canTake } from "./inventory";
import { type ItemId, type Stack, stackSize } from "./items";
import { KINDS, tilesOf } from "./kinds";
import { M } from "./messages";
import { type Recipe, recipeOf, recipesFor } from "./recipes";
import { opens, storePut, storeTake } from "./storage";
import { SMELTER_COAL_TICKS, TUNING, ticksOf } from "./tuning";
import type {
  Action,
  Building,
  Event,
  MachineState,
  MachineStatus,
  PlayerHead,
  World,
} from "./types";
import { takerOf } from "./upgrades";
import { buildingAt, locate, type WorldView } from "./world";
import { invOf } from "./worldstate";

export const SLOT_FUEL = 3;
export const SLOT_OUT = 4;

/** A new machine's state: no recipe, nothing in it. */
export const emptyMachine = (): MachineState => ({ in: [], out: 0, t: 0 });

/** The state of the machine `b`, or undefined (not a machine, or no record). */
export function machineOf(world: WorldView, b: Building): MachineState | undefined {
  if (!KINDS[b.kind].works) return undefined;
  const { key, index } = locate(b.x, b.y);
  return world.chunks[key]?.machine?.[index];
}

/** The chosen recipe of a machine. */
export const recipeIn = (m: MachineState): Recipe | undefined =>
  m.r === undefined ? undefined : recipeOf(m.r);

/** Ticks one craft of `recipe` takes in a machine of this speed: never faster than the table. */
export const craftTicks = (recipe: Recipe, speed: number): number =>
  ticksOf(recipe.seconds / speed);

/** Ticks one craft of the machine's recipe takes, or 0 without a recipe. */
export function craftTicksOf(b: Pick<Building, "kind">, m: MachineState): number {
  const recipe = recipeIn(m);
  const works = KINDS[b.kind].works;
  return recipe && works ? craftTicks(recipe, works.speed) : 0;
}

/** A count in a slot; fuel and burning count 0 when absent. */
export function slotCount(m: MachineState, slot: number): number {
  if (slot === SLOT_FUEL) return m.f ?? 0;
  if (slot === SLOT_OUT) return m.out;
  return m.in[slot] ?? 0;
}

/** Sets a count in a slot; a fuel count of 0 is left out of the record. */
export function setSlotCount(m: MachineState, slot: number, n: number): void {
  if (slot === SLOT_FUEL) {
    if (n > 0) m.f = n;
    else delete m.f;
  } else if (slot === SLOT_OUT) m.out = n;
  else m.in[slot] = n;
}

/** The item a slot holds, or null when the slot cannot hold anything now. */
export function slotItem(b: Pick<Building, "kind">, m: MachineState, slot: number): ItemId | null {
  const works = KINDS[b.kind].works;
  if (!works) return null;
  const recipe = recipeIn(m);
  if (slot === SLOT_FUEL) return works.fuel ? "coal" : null;
  if (slot === SLOT_OUT) return recipe ? recipe.output.item : null;
  return recipe?.fed[slot]?.item ?? null;
}

/**
 * The room a slot has for `item`: 0 refuses it. An input takes the chosen recipe's input at that
 * index, the fuel slot takes coal (also with no recipe chosen), the output takes nothing.
 */
export function accepts(
  b: Pick<Building, "kind">,
  m: MachineState,
  slot: number,
  item: ItemId,
): number {
  if (slot === SLOT_OUT || slotItem(b, m, slot) !== item) return 0;
  return Math.max(0, stackSize(item) - slotCount(m, slot));
}

/** The first input or fuel slot with room for `item`, or -1. */
export function slotFor(b: Pick<Building, "kind">, m: MachineState, item: ItemId): number {
  for (let slot = 0; slot < SLOT_OUT; slot++) if (accepts(b, m, slot, item) > 0) return slot;
  return -1;
}

/**
 * What an arm facing the machine takes up now. From a belt or splitter it is whatever the slot
 * has room for (the larger buffer keeps a belt that mixes items moving); from a chest or another
 * machine it is an input below `armFillFactor` crafts' worth or fuel below `armFuelMax`.
 */
export function armWants(
  b: Pick<Building, "kind">,
  m: MachineState,
  fromBelt: boolean,
): (item: ItemId) => boolean {
  return (item) => {
    const slot = slotFor(b, m, item);
    if (slot < 0) return false;
    if (fromBelt) return true;
    if (slot === SLOT_FUEL) return (m.f ?? 0) < TUNING.armFuelMax;
    const need = recipeIn(m)?.fed[slot]?.n ?? 0;
    return (m.in[slot] ?? 0) < TUNING.armFillFactor * need;
  };
}

/** The slots that hold something: inputs, fuel, output, in that order. */
export function heldUnits(
  b: Pick<Building, "kind">,
  m: MachineState,
): { slot: number; item: ItemId; n: number }[] {
  const units: { slot: number; item: ItemId; n: number }[] = [];
  for (const slot of [0, 1, 2, SLOT_FUEL, SLOT_OUT]) {
    const item = slotItem(b, m, slot);
    const n = slotCount(m, slot);
    if (item !== null && n > 0) units.push({ slot, item, n });
  }
  return units;
}

/** The inputs of the craft in progress, which left the slots when it started. */
export function runningStacks(m: MachineState): Stack[] {
  const recipe = recipeIn(m);
  if (!m.w || !recipe) return [];
  return recipe.fed.map((s) => ({ item: s.item, n: s.n }));
}

/** True when every input is in its slot. */
const hasInputs = (recipe: Recipe, m: MachineState): boolean =>
  recipe.fed.every((s, i) => (m.in[i] ?? 0) >= s.n);

/**
 * One factory tick of one machine. With no craft running, one starts when every input is there,
 * the output has room and (a smelter) there is fuel; the inputs leave the slots at once. A smelter
 * takes a coal when the burning one is spent and stands still without any. A craft that has run
 * `craftTicks` puts its output in the slot; the next one starts on the next tick.
 */
export function stepMachine(b: Pick<Building, "kind">, m: MachineState): void {
  const works = KINDS[b.kind].works;
  const recipe = recipeIn(m);
  if (!works || !recipe) return;
  if (!m.w) {
    if (!hasInputs(recipe, m)) return;
    if (m.out + recipe.output.n > stackSize(recipe.output.item)) return;
    if (works.fuel && (m.b ?? 0) <= 0 && (m.f ?? 0) <= 0) return;
    recipe.fed.forEach((s, i) => {
      m.in[i] = (m.in[i] ?? 0) - s.n;
    });
    m.w = 1;
    m.t = 0;
  }
  if (works.fuel) {
    if ((m.b ?? 0) <= 0) {
      if ((m.f ?? 0) <= 0) return; // no coal: it stands still mid-craft
      setSlotCount(m, SLOT_FUEL, (m.f ?? 0) - 1);
      m.b = SMELTER_COAL_TICKS;
    }
    m.b = (m.b ?? 0) - 1;
    if (m.b <= 0) delete m.b;
  }
  m.t += 1;
  if (m.t >= craftTicks(recipe, works.speed)) {
    m.out += recipe.output.n;
    delete m.w;
    m.t = 0;
  }
}

/**
 * What a machine's picture shows. Missing input comes before missing fuel: a machine that waits
 * for input is `idle` whatever else it lacks. A craft in progress without coal is `nofuel`.
 */
export function machineStatus(b: Pick<Building, "kind">, m: MachineState): MachineStatus {
  const works = KINDS[b.kind].works;
  const recipe = recipeIn(m);
  if (!works || !recipe) return "norecipe";
  const fuelless = works.fuel === true && (m.b ?? 0) <= 0 && (m.f ?? 0) <= 0;
  if (m.w) return fuelless ? "nofuel" : "working";
  if (!hasInputs(recipe, m)) return "idle";
  if (m.out + recipe.output.n > stackSize(recipe.output.item)) return "full";
  return fuelless ? "nofuel" : "working";
}

// -- by hand ----------------------------------------------------------------------------------

/** True when the nearest tile of the building is within build reach of the player at `p`. */
export function machineInReach(
  b: Pick<Building, "kind" | "x" | "y" | "rot">,
  p: Pick<PlayerHead, "x" | "y">,
): boolean {
  const reach = TUNING.buildReachTiles;
  return tilesOf(b.kind, b.x, b.y, b.rot).some((t) => {
    const dx = t.x + 0.5 - p.x;
    const dy = t.y + 0.5 - p.y;
    return dx * dx + dy * dy <= reach * reach;
  });
}

/** Refuses a tile without the wanted building: "too far" unless the tile itself is in reach. */
function noMachine(p: Pick<PlayerHead, "x" | "y">, x: number, y: number): never {
  const dx = x + 0.5 - p.x;
  const dy = y + 0.5 - p.y;
  const reach = TUNING.buildReachTiles;
  throw new GameError(dx * dx + dy * dy <= reach * reach ? M.notAMachine : M.tooFar);
}

/**
 * The building with a panel (a machine, a chest, a mine) covering (x, y), when its nearest tile is
 * within reach (the sent tile need not be). Out of reach says "too far" whatever stands there, so a
 * guest cannot find where distant buildings are; "not a machine" is only said of a tile in reach.
 */
export function openableAt(
  world: World,
  p: Pick<PlayerHead, "x" | "y">,
  x: number,
  y: number,
): Building {
  const b = buildingAt(world, x, y);
  if (!b || !opens(b.kind)) noMachine(p, x, y);
  if (!machineInReach(b, p)) throw new GameError(M.tooFar);
  return b;
}

/** `openableAt` for the smelter or crafter itself: a chest or a mine is not one. */
export function machineAtTile(
  world: World,
  p: Pick<PlayerHead, "x" | "y">,
  x: number,
  y: number,
): { b: Building; m: MachineState } {
  const b = openableAt(world, p, x, y);
  const m = machineOf(world, b);
  if (!m) noMachine(p, x, y);
  return { b, m };
}

/** Moves what fits of an inventory slot into a machine or chest slot. Not an action in the stats. */
export function machinePut(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "machinePut" }>,
  emit: (e: Event) => void,
): void {
  const at = openableAt(world, p, a.x, a.y);
  if (!KINDS[at.kind].works) {
    storePut(world, at, invOf(world, actor), a, takerOf(actor, p, emit));
    return;
  }
  const { b, m } = machineAtTile(world, p, a.x, a.y);
  const inv = invOf(world, actor);
  const have = Number.isInteger(a.from) ? inv[a.from] : undefined;
  if (!have) throw new GameError(M.nothingInSlot);
  if (have.item !== a.item) throw new GameError(M.slotChanged);
  const room = accepts(b, m, a.slot, have.item);
  if (room <= 0) throw new GameError(M.machineRefuses);
  const moved = Math.min(have.n, room);
  inv[a.from] = have.n > moved ? { item: have.item, n: have.n - moved } : null;
  setSlotCount(m, a.slot, slotCount(m, a.slot) + moved);
}

/** Moves what fits of a machine, chest or mine slot into the inventory. Not an action in the stats. */
export function machineTake(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "machineTake" }>,
  emit: (e: Event) => void,
): void {
  const at = openableAt(world, p, a.x, a.y);
  if (!KINDS[at.kind].works) {
    storeTake(world, at, invOf(world, actor), a.slot, takerOf(actor, p, emit));
    return;
  }
  const { b, m } = machineAtTile(world, p, a.x, a.y);
  const item = slotItem(b, m, a.slot);
  const n = slotCount(m, a.slot);
  if (item === null || n <= 0) throw new GameError(M.nothingToTake);
  const left = addItem(invOf(world, actor), item, n);
  if (left === n) throw new GameError(M.inventoryFull);
  setSlotCount(m, a.slot, left);
}

/**
 * Picks a recipe. All or nothing: the input slots, the output slot and the inputs of the running
 * craft go to the changer, or it is refused. The fuel and the burning coal stay. The recipe it has
 * already changes nothing.
 */
export function machineRecipe(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "machineRecipe" }>,
): void {
  const { b, m } = machineAtTile(world, p, a.x, a.y);
  const recipe = recipeOf(a.recipe);
  if (!recipe || !recipesFor(b.kind).some((r) => r.id === recipe.id)) {
    throw new GameError(M.cannotMakeThat);
  }
  if (m.r === recipe.id) return;
  const inv = invOf(world, actor);
  const back: Stack[] = [
    ...heldUnits(b, m)
      .filter((u) => u.slot !== SLOT_FUEL)
      .map((u) => ({ item: u.item, n: u.n })),
    ...runningStacks(m),
  ];
  if (!canTake(inv, back)) throw new GameError(M.makeRoom);
  for (const s of back) addItem(inv, s.item, s.n);
  m.r = recipe.id;
  m.in = recipe.fed.map(() => 0);
  m.out = 0;
  delete m.w;
  m.t = 0;
}
