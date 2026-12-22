/**
 * Characters (2B, d19, d20, d36, d123, d162, d227, d228): what a world keeps of a player between
 * rooms. A seat plays one character; a player who leaves puts theirs down, and it stays in the
 * world with its items, out of reach, until the owner picks it for someone. Everything here is
 * pure; the host and every page's copy apply the same events through these functions.
 *
 * The device id (`PeerInfo.meta.device`) is only a hint for the owner's prompt: the owner confirms
 * every pick (d123), so a guest that sends another device's id gains nothing.
 */
import { GameError, type PlayerId } from "@games/game";
import { addItem, cloneInventory, emptyInventory } from "./inventory";
import { worldFull } from "./limit";
import { M } from "./messages";
import { recipeOf } from "./recipes";
import { freeSpawn } from "./seats";
import { TUNING } from "./tuning";
import type { Action, Character, Event, Pick, Plays, State } from "./types";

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

const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

/**
 * The character a seat puts down: its pose and items. What the hand crafting queue still holds
 * (items taken out of the inventory for crafts that did not finish) goes back into the inventory as
 * far as it fits; the rest is lost with the queue. Changes nothing.
 */
export function shelve(state: State, id: PlayerId): Character | null {
  const p = own(state.players, id);
  const plays = own(state.plays, id);
  if (!p || !plays) return null;
  const inv = cloneInventory(p.inv);
  for (const group of p.craft) {
    const recipe = recipeOf(group.recipe);
    recipe?.inputs.forEach((input, i) => {
      const held = group.held[i] ?? 0;
      if (held > 0) addItem(inv, input.item, held);
    });
  }
  return { id: plays.c, name: plays.name, inv, x: p.x, y: p.y, lastDevice: plays.device };
}

/** Files a character that no seat plays now. */
export function putDown(state: State, ch: Character): void {
  state.characters[ch.id] = cloneCharacter(ch);
}

/** Notes that "c<n>" exists, so the next new character is numbered above it. */
export function noteCharacter(state: State, id: string): void {
  const n = charNumber(id);
  if (n !== null) state.nextChar = Math.max(state.nextChar, n + 1);
}

/**
 * A copy takes `left`: the seat's figure is gone, and the character it played is unassigned (d36).
 * Without `ch` (an event from before 2B) only the seat goes.
 */
export function applyLeft(state: State, id: PlayerId, ch: Character | undefined): void {
  state.seats = state.seats.filter((s) => s !== id);
  state.votes = state.votes.filter((v) => v !== id);
  if (!ch) return;
  putDown(state, ch);
  delete state.players[id];
  delete state.plays[id];
}

/** What a character looks like in the lists the owner reads. */
export interface CharacterRow extends Character {
  /** The seat that plays it now, or null when it is unassigned. */
  seat: PlayerId | null;
}

/** Every character of the world, played ones first (seat order), then the unassigned by id. */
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
export function freeCharacters(state: State): Character[] {
  return Object.values(state.characters).sort(
    (a, b) => (charNumber(a.id) ?? 0) - (charNumber(b.id) ?? 0) || (a.id < b.id ? -1 : 1),
  );
}

/**
 * The unassigned character this device played last (the owner's prompt suggests it, d123), or
 * null. Several: the newest. The device id is only a hint.
 */
export function suggestFor(
  characters: Iterable<Character>,
  device: string | undefined,
): string | null {
  if (!device) return null;
  let best: Character | null = null;
  for (const c of characters) {
    if (c.lastDevice !== device) continue;
    if (best === null || (charNumber(c.id) ?? 0) >= (charNumber(best.id) ?? 0)) best = c;
  }
  return best ? best.id : null;
}

/** What the owner's prompt for a joiner offers (d162, d227, d228). */
export interface JoinOptions {
  /** The unassigned character the joiner's device played last, or null. */
  suggested: string | null;
  /** Unassigned characters the owner may pick (not already picked for another joiner). */
  free: Character[];
  /**
   * The full prompt (play as, pick another, new, Refuse) shows only when there is a real choice:
   * at least one free character. Otherwise the plain "Let in" / "Refuse".
   */
  choice: boolean;
  /** A new character fits the world (d143): the "new character" button, and the plain "Let in". */
  canCreate: boolean;
  /**
   * An existing character fits: the seat's footprint alone is enough. False: no pick is possible,
   * the joiner stays pending and the owner sees `M.full`. True with `canCreate` false: offer only
   * `free`, with `M.full` as the reason.
   */
  canPick: boolean;
}

/**
 * Reads ahead what `admit` will decide, to choose the prompt's buttons. The `admit` call at the
 * tick boundary decides (it reads the same function).
 */
export function joinOptions(state: State, player: PlayerId, device: string): JoinOptions {
  const taken = new Set(
    Object.entries(state.picks)
      .filter(([id, p]) => id !== player && p.c !== null)
      .map(([, p]) => p.c),
  );
  const free = freeCharacters(state).filter((c) => !taken.has(c.id));
  const seats = state.seats.includes(player) ? state.seats : [...state.seats, player];
  return {
    suggested: suggestFor(free, device),
    free,
    choice: free.length > 0,
    canCreate: !worldFull(state, seats, [], 0),
    canPick: !worldFull(state, seats, [], -1),
  };
}

/** The pick that holds for this joiner, or undefined (no pick: a new character). */
export const pickOf = (state: State, player: PlayerId): Pick | undefined =>
  own(state.picks, player);

/** Another pending joiner's pick already holds this character. */
function heldByOther(state: State, player: PlayerId, c: string): boolean {
  return Object.entries(state.picks).some(([id, p]) => id !== player && p.c === c);
}

/** The owner picks the character of a joiner who waits (the let-in follows). */
export function pickCharacter(
  state: State,
  a: Extract<Action, { type: "pick" }>,
  emit: (e: Event) => void,
): void {
  if (!isPlayerKey(a.player)) throw new GameError(M.notAPlayer);
  if (state.seats.includes(a.player)) throw new GameError(M.alreadySeated);
  if (a.character !== null) {
    if (!Object.hasOwn(state.characters, a.character)) throw new GameError(M.notACharacter);
    if (heldByOther(state, a.player, a.character)) throw new GameError(M.charTaken);
  }
  const picks: Record<PlayerId, Pick> = {};
  for (const [id, p] of Object.entries(state.picks)) if (id !== a.player) picks[id] = { ...p };
  picks[a.player] = { c: a.character, device: a.device };
  for (const id of Object.keys(picks)) {
    if (Object.keys(picks).length <= TUNING.picksMax) break;
    delete picks[id]; // the oldest goes
  }
  state.picks = picks;
  emit({ t: "picks", picks: structuredClone(picks) });
}

/** A copy takes the `picks` event. */
export function applyPicks(state: State, picks: Record<PlayerId, Pick>): void {
  state.picks = structuredClone(picks);
}

/** The owner moves a seated player to another character (or a new one); the old one is put down. */
export function assignCharacter(
  state: State,
  a: Extract<Action, { type: "assign" }>,
  emit: (e: Event) => void,
): void {
  const p = isPlayerKey(a.player) ? own(state.players, a.player) : undefined;
  const plays = isPlayerKey(a.player) ? own(state.plays, a.player) : undefined;
  if (!p || !plays || !state.seats.includes(a.player)) throw new GameError(M.notAPlayer);
  if (a.character === plays.c) return;
  const taken = a.character === null ? undefined : own(state.characters, a.character);
  if (a.character !== null) {
    if (!taken) throw new GameError(M.notACharacter);
    if (heldByOther(state, a.player, a.character)) throw new GameError(M.charTaken);
  } else if (worldFull(state, state.seats, [], 1)) {
    throw new GameError(M.full);
  }
  const drop = shelve(state, a.player) as Character;
  const device = plays.device;
  const e: Extract<Event, { t: "assign" }> = taken
    ? {
        t: "assign",
        p: a.player,
        c: taken.id,
        cn: taken.name,
        dev: device,
        x: taken.x,
        y: taken.y,
        inv: cloneInventory(taken.inv),
        drop,
      }
    : (() => {
        const at = freeSpawn(state);
        return {
          t: "assign" as const,
          p: a.player,
          c: charId(state.nextChar),
          cn: state.names[a.player] ?? plays.name,
          dev: device,
          x: at.x,
          y: at.y,
          inv: emptyInventory(),
          drop,
        };
      })();
  applyAssign(state, e);
  emit(e);
}

/** A copy takes the `assign` event (the host applied the same). */
export function applyAssign(state: State, e: Extract<Event, { t: "assign" }>): void {
  const p = own(state.players, e.p);
  if (!p) return;
  if (e.drop) putDown(state, e.drop);
  delete state.characters[e.c];
  noteCharacter(state, e.c);
  p.x = e.x;
  p.y = e.y;
  p.inv = cloneInventory(e.inv);
  p.job = null;
  p.craft = [];
  state.plays[e.p] = { c: e.c, name: e.cn, device: e.dev };
}

/** The owner ends the waiting slip of a world resumed from the entry screen. */
export function goOn(state: State, emit: (e: Event) => void): void {
  if (!state.waiting) return;
  delete state.waiting;
  emit({ t: "wait", on: false });
}

/** A copy takes the `wait` event. */
export function applyWait(state: State, on: boolean): void {
  if (on) state.waiting = true;
  else delete state.waiting;
}

/** A plays record as a joiner's event reads it. */
export const playsOf = (c: Character, device: string): Plays => ({
  c: c.id,
  name: c.name,
  device,
});
