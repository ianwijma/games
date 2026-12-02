/**
 * Loot and inventory (plan S5). Loot lies on the board as cards `[id, kind, x, y, mag?]`. Two gun
 * slots, one melee slot, armour in three tiers, a bandage count (3, or 6 with the dice bag). Ammo,
 * bandages, better armour and the bag are picked up by walking over them (`autoPickup`, seat order, so the
 * lower seat wins a clash). Everything else goes through the actions below, which check first and
 * change after.
 */
import { GameError, type Random } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { maxHpOfSeat } from "./config";
import {
  type Event,
  type GunSlot,
  type Inventory,
  isArmourKind,
  isGunKind,
  KIND,
  type LootEntry,
  type Player,
  type Scratch,
  type SlotId,
  type State,
} from "./types";
import { GUNS, LOOT_WEIGHTS, RULES } from "./weapons";
import { mapOf, pl, resolveCircle } from "./world";

type Ctx = RealtimeContext<Event>;

const CARD_RADIUS = 0.3;

function q2(v: number): number {
  return Math.round(v * 100) / 100;
}

function copyGun(g: GunSlot): GunSlot {
  return g ? [g[0], g[1]] : null;
}

export function inventoryOf(p: Player): Inventory {
  return {
    guns: [copyGun(p.guns[0]), copyGun(p.guns[1])],
    slot: p.slot,
    melee: p.melee,
    bag: p.bag,
    heals: p.heals,
    healAt: p.healAt,
    ammo: p.ammo,
    armour: p.armour,
  };
}

export function applyInventory(p: Player, inv: Inventory): void {
  p.guns = [copyGun(inv.guns[0]), copyGun(inv.guns[1])];
  p.slot = inv.slot;
  p.melee = inv.melee;
  p.bag = inv.bag;
  p.heals = inv.heals;
  p.healAt = inv.healAt;
  p.ammo = inv.ammo;
  p.armour = inv.armour;
}

export function emitInventory(state: State, ctx: Ctx, seat: number): void {
  ctx.emit({ t: "inv", seat, inv: inventoryOf(pl(state, seat)) });
}

export function fullMag(kind: number): number | undefined {
  return GUNS[kind]?.magazine;
}

// -- the ground --------------------------------------------------------------

function pushLoot(state: State, kind: number, x: number, y: number, mag?: number): LootEntry {
  const e: LootEntry = [state.nextLoot++, kind, q2(x), q2(y)];
  if (isGunKind(kind)) e.push(mag ?? fullMag(kind) ?? 0);
  // A dropped reserve keeps its size; a card from the map carries nothing (the default amount).
  else if (kind === KIND.ammo && mag !== undefined) e.push(mag);
  state.loot.push(e);
  return e;
}

/** Puts a card on the ground, pruning the oldest dropped cards past the cap. */
export function addLoot(
  state: State,
  ctx: Ctx,
  kind: number,
  x: number,
  y: number,
  mag?: number,
): void {
  const e = pushLoot(state, kind, x, y, mag);
  ctx.emit({ t: "spawn", loot: [...e] as LootEntry });
  while (state.loot.length > RULES.maxLoot) {
    // The oldest dropped card goes (never the one just put down), else the oldest of all.
    let i = state.loot.findIndex((l) => l[0] >= state.firstDrop && l[0] !== e[0]);
    if (i < 0) i = 0;
    const [gone] = state.loot.splice(i, 1);
    if (gone) ctx.emit({ t: "take", id: gone[0], by: -1 });
  }
}

export function removeLoot(state: State, ctx: Ctx, id: number, by: number): void {
  const i = state.loot.findIndex((l) => l[0] === id);
  if (i < 0) return;
  state.loot.splice(i, 1);
  ctx.emit({ t: "take", id, by });
}

/** The initial loot: one card at every loot spot, kind from the weight table. */
export function spawnInitialLoot(state: State, random: Random, factor = 1): void {
  const map = mapOf(state);
  const total = LOOT_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  const draw = (): number => {
    let r = random.next() * total;
    let kind = LOOT_WEIGHTS[0]?.[0] ?? KIND.ammo;
    for (const [k, w] of LOOT_WEIGHTS) {
      kind = k;
      r -= w;
      if (r < 0) break;
    }
    return kind;
  };
  const spots = map.lootSpots.slice(0, RULES.maxLoot);
  spots.forEach((spot, i) => {
    // Fewer cards: a spot stays empty with the missing share. (At factor 1 nothing extra is drawn.)
    if (factor < 1 && random.next() >= factor) return;
    pushLoot(state, draw(), spot.x, spot.y);
    // More cards: a spot gets a second card next to the first with the extra share, but never one
    // that would leave a later spot without room under the cap.
    const later = spots.length - i - 1;
    if (factor > 1 && state.loot.length + later < RULES.maxLoot && random.next() < factor - 1) {
      const a = random.next() * Math.PI * 2;
      const [x, y] = resolveCircle(
        map,
        spot.x + Math.cos(a) * 0.7,
        spot.y + Math.sin(a) * 0.7,
        CARD_RADIUS,
      );
      pushLoot(state, draw(), x, y);
    }
  });
  state.firstDrop = state.nextLoot;
}

/** A spot for the `n`th card dropped around a token. */
function around(state: State, p: Player, n: number): [number, number] {
  const a = n * 2.399;
  const r = 0.6 + 0.12 * n;
  return resolveCircle(mapOf(state), p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, CARD_RADIUS);
}

function inFront(state: State, p: Player, dist = 0.9): [number, number] {
  return resolveCircle(
    mapOf(state),
    p.x + Math.cos(p.aim) * dist,
    p.y + Math.sin(p.aim) * dist,
    CARD_RADIUS,
  );
}

// -- walking over cards ------------------------------------------------------

/** The most bandages `p` can carry. */
export function healCapOf(p: Player): number {
  return p.bag ? RULES.healCapBag : RULES.healCap;
}

/** Ammo, bandages, better armour and the bag, picked up by walking over them. Seat order decides clashes. */
export function autoPickup(state: State, ctx: Ctx): void {
  if (state.loot.length === 0) return;
  const r2 = RULES.autoPickupRadius * RULES.autoPickupRadius;
  state.players.forEach((p, seat) => {
    if (!p.alive || p.gliding) return;
    let changed = false;
    for (const e of [...state.loot]) {
      const kind = e[1];
      if (kind < KIND.ammo) continue;
      if ((e[2] - p.x) ** 2 + (e[3] - p.y) ** 2 > r2) continue;
      if (kind === KIND.bandage) {
        if (p.heals >= healCapOf(p)) continue;
        p.heals += 1;
        removeLoot(state, ctx, e[0], seat);
      } else if (kind === KIND.ammo) {
        if (p.ammo >= RULES.ammoCap) continue;
        p.ammo = Math.min(RULES.ammoCap, p.ammo + (e[4] ?? RULES.ammoPerCard));
        removeLoot(state, ctx, e[0], seat);
      } else if (isArmourKind(kind)) {
        const tier = kind - KIND.ammo;
        if (tier <= p.armour) continue;
        const old = p.armour;
        p.armour = tier;
        removeLoot(state, ctx, e[0], seat);
        if (old > 0) addLoot(state, ctx, KIND.ammo + old, e[2], e[3]);
      } else if (kind === KIND.diceBag) {
        if (p.bag) continue;
        p.bag = true;
        removeLoot(state, ctx, e[0], seat);
      } else continue;
      changed = true;
    }
    if (changed) emitInventory(state, ctx, seat);
  });
}

// -- actions -----------------------------------------------------------------

function mustAct(p: Player): void {
  if (!p.alive) throw new GameError("You are out");
  if (p.gliding) throw new GameError("Hop off first");
}

/** Takes the card `lootId` into `slot` at once; the old content of the slot lands on the ground there. */
export function pickUp(state: State, ctx: Ctx, seat: number, lootId: number, slot: SlotId): void {
  const e = checkPickUp(state, seat, lootId, slot);
  takeCard(state, ctx, seat, e, slot);
}

/**
 * The action's way in: checks like `pickUp` (nothing changes, GameError when refused) and then
 * queues the claim. All claims of a tick are resolved together by `resolveClaims`, in seat order.
 */
export function claimPickUp(
  state: State,
  scratch: Scratch,
  seat: number,
  lootId: number,
  slot: SlotId,
): void {
  checkPickUp(state, seat, lootId, slot);
  scratch.claims.push([seat, lootId, slot]);
}

/** Start of a tick: the queued claims, lowest seat first (arrival order within a seat). A claim whose card or conditions are gone does nothing. */
export function resolveClaims(state: State, scratch: Scratch, ctx: Ctx): void {
  if (scratch.claims.length === 0) return;
  const claims = scratch.claims
    .map((c, i) => ({ c, i }))
    .sort((a, b) => a.c[0] - b.c[0] || a.i - b.i);
  scratch.claims = [];
  for (const { c } of claims) {
    try {
      pickUp(state, ctx, c[0], c[1], c[2]);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      // The action was answered "accepted" when it was registered; this is its real outcome.
      ctx.emit({ t: "claimLost", seat: c[0], loot: c[1] });
    }
  }
}

/** Throws (GameError) before any change when `seat` cannot take card `lootId` into `slot`. */
function checkPickUp(state: State, seat: number, lootId: number, slot: SlotId): LootEntry {
  const p = pl(state, seat);
  mustAct(p);
  const e = state.loot.find((l) => l[0] === lootId);
  if (!e) throw new GameError("That card is gone");
  if (Math.hypot(e[2] - p.x, e[3] - p.y) > RULES.pickupReach) throw new GameError("Too far away");
  const kind = e[1];
  if (isGunKind(kind)) {
    if (slot > 1) throw new GameError("Guns go in Gun 1 or Gun 2");
  } else if (kind === KIND.rulebook) {
    if (slot !== 2) throw new GameError("The rulebook goes in Melee");
  } else if (kind === KIND.bandage) {
    if (p.heals >= healCapOf(p)) throw new GameError("Bandages are full");
  } else if (isArmourKind(kind)) {
    if (kind - KIND.ammo <= p.armour) throw new GameError("You wear better armour");
  } else if (kind === KIND.diceBag) {
    if (p.bag) throw new GameError("You have a bag already");
  } else if (kind === KIND.ammo) {
    if (p.ammo >= RULES.ammoCap) throw new GameError("Ammo is full");
  } else throw new GameError("Cannot pick that up");
  return e;
}

function takeCard(state: State, ctx: Ctx, seat: number, e: LootEntry, slot: SlotId): void {
  const p = pl(state, seat);
  const lootId = e[0];
  const kind = e[1];
  const [x, y] = [e[2], e[3]];
  const mag = e[4];
  removeLoot(state, ctx, lootId, seat);
  if (isGunKind(kind)) {
    const old = p.guns[slot as 0 | 1];
    p.guns[slot as 0 | 1] = [kind, mag ?? fullMag(kind) ?? 0];
    if (p.slot === slot || p.guns[p.slot] === null) {
      p.slot = slot as 0 | 1;
      p.reloadAt = 0;
    }
    if (old) addLoot(state, ctx, old[0], x, y, old[1]);
  } else if (kind === KIND.rulebook) {
    const old = p.melee;
    p.melee = KIND.rulebook;
    if (old === KIND.rulebook) addLoot(state, ctx, old, x, y);
  } else if (kind === KIND.bandage) {
    p.heals += 1;
  } else if (isArmourKind(kind)) {
    const old = p.armour;
    p.armour = kind - KIND.ammo;
    if (old > 0) addLoot(state, ctx, KIND.ammo + old, x, y);
  } else if (kind === KIND.diceBag) {
    p.bag = true;
  } else {
    p.ammo = Math.min(RULES.ammoCap, p.ammo + (mag ?? RULES.ammoPerCard));
  }
  emitInventory(state, ctx, seat);
}

/** See `SwapAction`. */
export function swapSlots(state: State, ctx: Ctx, seat: number, a: SlotId, b: SlotId): void {
  const p = pl(state, seat);
  mustAct(p);
  if (a <= 1 && b <= 1) {
    if (a === b) {
      if (p.guns[a as 0 | 1] === null) throw new GameError("That slot is empty");
      if (p.slot === a) throw new GameError("Already in hand");
      p.slot = a as 0 | 1;
    } else {
      [p.guns[0], p.guns[1]] = [p.guns[1], p.guns[0]];
    }
    p.reloadAt = 0;
  } else {
    throw new GameError("Those slots do not swap");
  }
  emitInventory(state, ctx, seat);
}

/**
 * Starts a heal: it completes `RULES.healTicks` later (`finishHeal`) and gives 25 health for one
 * bandage. Refused at full health, without bandages, while reloading or when already healing.
 * Like a reload it is cancelled by shooting or swinging (`cancelHeal`).
 */
export function applyUse(state: State, ctx: Ctx, seat: number): void {
  const p = pl(state, seat);
  mustAct(p);
  if (p.hp >= maxHpOfSeat(state, seat)) throw new GameError("Already at full health");
  if (p.heals <= 0) throw new GameError("No bandages");
  if (p.healAt !== 0) throw new GameError("Already healing");
  if (p.reloadAt !== 0) throw new GameError("Reloading");
  p.healAt = ctx.tick + RULES.healTicks;
  emitInventory(state, ctx, seat);
}

/** Drops a running heal; the bandage is not used. */
export function cancelHeal(p: Player): void {
  p.healAt = 0;
}

/** Completes a due heal. Returns true when the tick changed the inventory. */
export function finishHeal(p: Player, tick: number, maxHp: number = RULES.health): boolean {
  if (p.healAt === 0 || tick < p.healAt) return false;
  p.healAt = 0;
  // Not at 0 health: damage dealt since the last tick is settled later this tick, and a heal must
  // not bring a knocked-out token back.
  if (p.heals > 0 && p.hp > 0 && p.hp < maxHp) {
    p.heals -= 1;
    p.hp = Math.min(maxHp, p.hp + RULES.bandageHeal);
  }
  return true;
}

/**
 * Where a dropped bandage lands: in front of the token, but outside the walk-over radius even after
 * a wall pushed it back. Tries the other directions in a fixed order; refuses when none fits.
 */
function bandageSpot(state: State, p: Player): [number, number] {
  const dist = RULES.autoPickupRadius + 0.4;
  for (const turn of [0, 2, -2, 4, 1, -1, 3, -3]) {
    const a = p.aim + (turn * Math.PI) / 4;
    const [x, y] = resolveCircle(
      mapOf(state),
      p.x + Math.cos(a) * dist,
      p.y + Math.sin(a) * dist,
      CARD_RADIUS,
    );
    // Measured where the card is stored (rounded), with a margin for the token's own rounding.
    if (Math.hypot(q2(x) - p.x, q2(y) - p.y) > RULES.autoPickupRadius + 0.02) return [x, y];
  }
  throw new GameError("No room to drop that here");
}

/** Puts the content of `slot` on the ground in front of the token. */
export function dropSlot(state: State, ctx: Ctx, seat: number, slot: SlotId): void {
  const p = pl(state, seat);
  mustAct(p);
  if (slot <= 1) {
    const g = p.guns[slot as 0 | 1];
    if (!g) throw new GameError("That slot is empty");
    const [x, y] = inFront(state, p);
    p.guns[slot as 0 | 1] = null;
    if (p.slot === slot) {
      p.reloadAt = 0;
      if (p.guns[slot === 0 ? 1 : 0]) p.slot = slot === 0 ? 1 : 0;
    }
    addLoot(state, ctx, g[0], x, y, g[1]);
  } else if (slot === 2) {
    if (p.melee !== KIND.rulebook) throw new GameError("Bare hands cannot be dropped");
    const [x, y] = inFront(state, p);
    p.melee = KIND.flick;
    addLoot(state, ctx, KIND.rulebook, x, y);
  } else {
    if (p.heals <= 0) throw new GameError("That slot is empty");
    // Past the walk-over radius, or the next tick would pick it straight back up.
    const [x, y] = bandageSpot(state, p);
    p.heals -= 1;
    if (p.heals === 0) p.healAt = 0;
    addLoot(state, ctx, KIND.bandage, x, y);
  }
  emitInventory(state, ctx, seat);
}

/** A knocked-out player's whole kit becomes cards around the token. */
export function dropEverything(state: State, ctx: Ctx, seat: number): void {
  const p = pl(state, seat);
  let n = 0;
  const put = (kind: number, mag?: number) => {
    const [x, y] = around(state, p, n++);
    addLoot(state, ctx, kind, x, y, mag);
  };
  for (const g of p.guns) if (g) put(g[0], g[1]);
  if (p.melee === KIND.rulebook) put(KIND.rulebook);
  if (p.armour > 0) put(KIND.ammo + p.armour);
  if (p.bag) put(KIND.diceBag);
  for (let i = 0; i < p.heals; i++) put(KIND.bandage);
  if (p.ammo > 0) put(KIND.ammo, p.ammo);
  p.guns = [null, null];
  p.slot = 0;
  p.melee = KIND.flick;
  p.bag = false;
  p.heals = 0;
  p.healAt = 0;
  p.ammo = 0;
  p.armour = 0;
  p.reloadAt = 0;
  emitInventory(state, ctx, seat);
}
