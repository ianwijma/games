/**
 * Characters (2B, d19, d20, d36, d123, d162, d227, d228): what a world keeps of a player between
 * rooms. A seat plays one character; a player who leaves puts theirs down, and it stays in the
 * world with its items, out of reach, until the owner picks it for someone. In 2C the head keeps a
 * character without its items; the items are the world's (`World.inv` for a played one,
 * `World.charInv` for an unassigned one). The host applies the rules to head and world; every
 * page's copy applies the same events to its head alone.
 *
 * The device id (`PeerInfo.meta.device`) is only a hint for the owner's prompt: the owner confirms
 * every pick (d123), so a guest that sends another device's id gains nothing.
 */
import { GameError, type PlayerId } from "@games/game";
import { cloneQueue } from "./craft";
import { addItem, canTake, cloneInventory, emptyInventory } from "./inventory";
import type { Slot } from "./items";
import { M } from "./messages";
import { type Recipe, recipeOf } from "./recipes";
import { freeSpawn } from "./seats";
import { TUNING } from "./tuning";
import type {
  Action,
  Character,
  CharacterHead,
  CraftGroup,
  Event,
  Head,
  Pick as OwnerPick,
  PlayerHead,
  Plays,
  State,
  Upgrades,
  World,
} from "./types";
import { unstick } from "./unstick";
import { isTool, type Tool, takeFinished, upgradesOf } from "./upgrades";
import { charInvOf, invOf } from "./worldstate";

/** The id of a character made by the rules: "c" and a number. */
export const charId = (n: number): string => `c${n}`;

const CHAR_ID = /^c[0-9]{1,10}$/;

/** True for an id a character may have: "c" and a number (`c12`). */
export const isCharId = (v: unknown): v is string => typeof v === "string" && CHAR_ID.test(v);

/** The number in a "c" id, or null. */
export function charNumber(id: string): number | null {
  const m = /^c([0-9]{1,10})$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** A device id is a UUID: letters, digits, "-" and "_", at most 36. Empty: unknown. */
const DEVICE = /^[A-Za-z0-9_-]{0,36}$/;
export const isDevice = (v: unknown): v is string => typeof v === "string" && DEVICE.test(v);

/** A player id that may key a record: no inherited name, no `__proto__`. */
export const isPlayerKey = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) && v !== "__proto__";

export const cloneCharacter = (c: Character): Character => ({ ...c, inv: cloneInventory(c.inv) });

/** A character as the head keeps it: without its items. */
export const headOf = (c: CharacterHead): CharacterHead => ({
  id: c.id,
  name: c.name,
  x: c.x,
  y: c.y,
  lastDevice: c.lastDevice,
  ...upgradesOf(c),
});

const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

/**
 * The ingredients a queued tool holds go back into the items. When they do not all fit, a craft of
 * it is kept as what it makes instead: the upgrade, which needs no slot, or for an owned tool a
 * spare in a free slot. Never both.
 */
function refundTool(who: Upgrades, items: Slot[], recipe: Recipe, tool: Tool, group: CraftGroup) {
  const held = recipe.inputs.map((_, i) => group.held[i] ?? 0);
  const back = () =>
    recipe.inputs.flatMap((input, i) => {
      const n = held[i] ?? 0;
      return n > 0 ? [{ item: input.item, n }] : [];
    });
  for (let n = group.n; n > 0 && !canTake(items, back()); n--) {
    if (!recipe.inputs.every((input, i) => (held[i] ?? 0) >= input.n)) break;
    if (!who[tool]) who[tool] = true;
    else if (addItem(items, tool, 1) > 0) break;
    recipe.inputs.forEach((input, i) => {
      held[i] = (held[i] ?? 0) - input.n;
    });
  }
  for (const s of back()) addItem(items, s.item, s.n);
}

/**
 * The character a seat puts down, from its pose, its items and its record: what the hand crafting
 * queue still holds (items taken out of the inventory for crafts that did not finish) goes back
 * into the items as far as it fits; the rest is lost with the queue. A queued tool loses nothing
 * (`refundTool`), so tools go last, when the items have taken what they can. Changes nothing.
 */
export function shelveFrom(
  p: Pick<PlayerHead, "x" | "y" | "craft" | "axe" | "pickaxe">,
  inv: Slot[],
  plays: Plays,
): Character {
  const items = cloneInventory(inv);
  const who = { ...upgradesOf(p), craft: cloneQueue(p.craft) };
  takeFinished(who);
  const tools: { recipe: Recipe; tool: Tool; group: CraftGroup }[] = [];
  for (const group of who.craft) {
    const recipe = recipeOf(group.recipe);
    if (recipe && isTool(recipe.output.item)) {
      tools.push({ recipe, tool: recipe.output.item, group });
      continue;
    }
    recipe?.inputs.forEach((input, i) => {
      const held = group.held[i] ?? 0;
      if (held > 0) addItem(items, input.item, held);
    });
  }
  for (const t of tools) refundTool(who, items, t.recipe, t.tool, t.group);
  return {
    id: plays.c,
    name: plays.name,
    inv: items,
    x: p.x,
    y: p.y,
    lastDevice: plays.device,
    ...upgradesOf(who),
  };
}

/** `shelveFrom` for a seat of the round: its pose and record from the head, its items from the world. */
export function shelve(head: Head, world: Pick<World, "inv">, id: PlayerId): Character | null {
  const p = own(head.players, id);
  const plays = own(head.plays, id);
  if (!p || !plays) return null;
  return shelveFrom(p, invOf(world, id), plays);
}

/** Files a character that no seat plays now: its record in the head, its items in the world. */
export function putDown(head: Head, world: Pick<World, "charInv">, ch: Character): void {
  head.characters[ch.id] = headOf(ch);
  world.charInv[ch.id] = cloneInventory(ch.inv);
}

/** Notes that "c<n>" exists, so the next new character is numbered above it. */
export function noteCharacter(head: Pick<Head, "nextChar">, id: string): void {
  const n = charNumber(id);
  if (n !== null) head.nextChar = Math.max(head.nextChar, n + 1);
}

/**
 * A copy takes `left`: the seat's figure is gone, and the character it played is unassigned (d36).
 * Without `ch` (an event from before 2B) only the seat goes.
 */
export function applyLeft(head: Head, id: PlayerId, ch: CharacterHead | undefined): void {
  head.seats = head.seats.filter((s) => s !== id);
  head.votes = head.votes.filter((v) => v !== id);
  if (!ch) return;
  head.characters[ch.id] = headOf(ch);
  delete head.players[id];
  delete head.plays[id];
}

/** What a character looks like in the lists the owner reads. */
export interface CharacterRow extends Character {
  /** The seat that plays it now, or null when it is unassigned. */
  seat: PlayerId | null;
}

/**
 * Every character of the world, played ones first (seat order), then the unassigned by id. Over a
 * page's picture (`State`): the items are what its area cache holds.
 */
export function charactersIn(state: State): CharacterRow[] {
  const rows: CharacterRow[] = [];
  for (const id of state.seats) {
    const p = own(state.players, id);
    const plays = own(state.plays, id);
    if (p && plays) {
      rows.push({
        id: plays.c,
        name: plays.name,
        inv: p.inv,
        x: p.x,
        y: p.y,
        lastDevice: plays.device,
        seat: id,
      });
    }
  }
  return [...rows, ...freeCharacters(state).map((c) => ({ ...c, seat: null }))];
}

/** The unassigned characters, by id number (newest last). A character a pick holds is still free. */
export function freeCharacters<C extends CharacterHead>(state: {
  characters: Record<string, C>;
}): C[] {
  return Object.values(state.characters).sort(
    (a, b) => (charNumber(a.id) ?? 0) - (charNumber(b.id) ?? 0) || (a.id < b.id ? -1 : 1),
  );
}

/**
 * The unassigned character this device played last (the owner's prompt suggests it, d123), or
 * null. Several: the newest. The device id is only a hint.
 */
export function suggestFor(
  characters: Iterable<CharacterHead>,
  device: string | undefined,
): string | null {
  if (!device) return null;
  let best: CharacterHead | null = null;
  for (const c of characters) {
    if (c.lastDevice !== device) continue;
    if (best === null || (charNumber(c.id) ?? 0) >= (charNumber(best.id) ?? 0)) best = c;
  }
  return best ? best.id : null;
}

/** The characters a world holds: the unassigned ones and the ones seats play. */
export function characterCount(state: Pick<Head, "characters" | "plays">): number {
  const ids = new Set(Object.keys(state.characters));
  for (const p of Object.values(state.plays)) ids.add(p.c);
  return ids.size;
}

/** The world holds as many characters as it may: a new one cannot join (`TUNING.maxCharacters`). */
export const worldFull = (state: Pick<Head, "characters" | "plays">): boolean =>
  characterCount(state) >= TUNING.maxCharacters;

/** What the owner's prompt for a joiner offers (d162, d227, d228). */
export interface JoinOptions {
  /** The world is at its character cap: only an unassigned character can be let in. */
  full: boolean;
  /** The unassigned character the joiner's device played last, or null. */
  suggested: string | null;
  /** Unassigned characters the owner may pick (not already picked for another joiner). */
  free: Character[];
  /**
   * The full prompt (play as, pick another, new, Refuse) shows only when there is a real choice:
   * at least one free character. Otherwise the plain "Let in" / "Refuse".
   */
  choice: boolean;
}

/** Reads ahead what the prompt for a joiner offers, from a page's picture of the round. */
export function joinOptions(state: State, player: PlayerId, device: string): JoinOptions {
  const taken = new Set(
    Object.entries(state.picks)
      .filter(([id, p]) => id !== player && p.c !== null)
      .map(([, p]) => p.c),
  );
  const free = freeCharacters(state).filter((c) => !taken.has(c.id));
  return {
    full: worldFull(state),
    suggested: suggestFor(free, device),
    free,
    choice: free.length > 0,
  };
}

/** The pick that holds for this joiner, or undefined (no pick: a new character). */
export const pickOf = (head: Pick<Head, "picks">, player: PlayerId): OwnerPick | undefined =>
  own(head.picks, player);

/** Another pending joiner's pick already holds this character. */
function heldByOther(head: Pick<Head, "picks">, player: PlayerId, c: string): boolean {
  return Object.entries(head.picks).some(([id, p]) => id !== player && p.c === c);
}

/** The owner picks the character of a joiner who waits (the let-in follows). */
export function pickCharacter(
  head: Head,
  a: Extract<Action, { type: "pick" }>,
  emit: (e: Event) => void,
): void {
  if (!isPlayerKey(a.player)) throw new GameError(M.notAPlayer);
  if (head.seats.includes(a.player)) throw new GameError(M.alreadySeated);
  if (a.character !== null) {
    if (!Object.hasOwn(head.characters, a.character)) throw new GameError(M.notACharacter);
    if (heldByOther(head, a.player, a.character)) throw new GameError(M.charTaken);
  }
  const picks: Record<PlayerId, OwnerPick> = {};
  for (const [id, p] of Object.entries(head.picks)) if (id !== a.player) picks[id] = { ...p };
  picks[a.player] = { c: a.character, device: a.device };
  for (const id of Object.keys(picks)) {
    if (Object.keys(picks).length <= TUNING.picksMax) break;
    delete picks[id]; // the oldest goes
  }
  head.picks = picks;
  emit({ t: "picks", picks: structuredClone(picks) });
}

/** A copy takes the `picks` event. */
export function applyPicks(head: Head, picks: Record<PlayerId, OwnerPick>): void {
  head.picks = structuredClone(picks);
}

/** The owner moves a seated player to another character (or a new one); the old one is put down. */
export function assignCharacter(
  head: Head,
  world: World,
  a: Extract<Action, { type: "assign" }>,
  emit: (e: Event) => void,
): void {
  const p = isPlayerKey(a.player) ? own(head.players, a.player) : undefined;
  const plays = isPlayerKey(a.player) ? own(head.plays, a.player) : undefined;
  if (!p || !plays || !head.seats.includes(a.player)) throw new GameError(M.notAPlayer);
  if (a.character === plays.c) return;
  const taken = a.character === null ? undefined : own(head.characters, a.character);
  if (a.character !== null) {
    if (!taken) throw new GameError(M.notACharacter);
    if (heldByOther(head, a.player, a.character)) throw new GameError(M.charTaken);
  }
  const drop = shelve(head, world, a.player) as Character;
  const device = plays.device;
  // The seat's items become the taken character's (or a new character's empty ones).
  const items = taken ? cloneInventory(charInvOf(world, taken.id)) : emptyInventory();
  // Put down by a ghost, the taken character may be inside a wall; a ghost's seat may stay there.
  const stand = taken && { x: taken.x, y: taken.y, ghost: p.ghost };
  if (stand) unstick(world, stand);
  const e: Extract<Event, { t: "assign" }> = taken
    ? {
        t: "assign",
        p: a.player,
        c: taken.id,
        cn: taken.name,
        dev: device,
        x: (stand as { x: number }).x,
        y: (stand as { y: number }).y,
        drop: headOf(drop),
      }
    : (() => {
        const at = freeSpawn(head, world);
        return {
          t: "assign" as const,
          p: a.player,
          c: charId(head.nextChar),
          cn: head.names[a.player] ?? plays.name,
          dev: device,
          x: at.x,
          y: at.y,
          drop: headOf(drop),
        };
      })();
  putDown(head, world, drop);
  delete world.charInv[e.c];
  world.inv[a.player] = items;
  applyAssign(head, e);
  emit(e);
}

/** A copy takes the `assign` event (the host applied the same to the head, and moved the items). */
export function applyAssign(head: Head, e: Extract<Event, { t: "assign" }>): void {
  const p = own(head.players, e.p);
  if (!p) return;
  if (e.drop) head.characters[e.drop.id] = headOf(e.drop);
  // The tools are the character's: the seat takes those of the one it plays now.
  const taken = own(head.characters, e.c);
  delete p.axe;
  delete p.pickaxe;
  if (taken) Object.assign(p, upgradesOf(taken));
  delete head.characters[e.c];
  noteCharacter(head, e.c);
  p.x = e.x;
  p.y = e.y;
  p.job = null;
  p.craft = [];
  head.plays[e.p] = { c: e.c, name: e.cn, device: e.dev };
}

/** The owner ends the waiting slip of a world resumed from the entry screen. */
export function goOn(head: Head, emit: (e: Event) => void): void {
  if (!head.waiting) return;
  delete head.waiting;
  emit({ t: "wait", on: false });
}

/** A copy takes the `wait` event. */
export function applyWait(head: Head, on: boolean): void {
  if (on) head.waiting = true;
  else delete head.waiting;
}

/** A plays record as a joiner's event reads it. */
export const playsOf = (c: CharacterHead, device: string): Plays => ({
  c: c.id,
  name: c.name,
  device,
});
