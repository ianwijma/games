/**
 * The in-round coach (pure): contextual tips shown while playing a real round in tutorial mode.
 *
 * There is no fixed order. Every tick the board hands `update` a small `ObsInput` of what the player
 * sees and does. `buildObs` turns it into an `Obs` (plain numbers and flags), `pickTip` chooses the
 * highest-priority tip whose `when` holds and that this player has not completed in this round, and
 * `completedBy` says which tips the player just did. `createCoach` wraps the three with the display
 * rules (a tip stays at least `MIN_SHOW_MS`, a done tip shows a tick mark for `DONE_MS`).
 *
 * Copy is written for two ways to play (touch, desktop) and takes its key names from bindings.ts.
 */
import { isGunKind, KIND, type LootEntry } from "../rules/types";
import { RULES } from "../rules/weapons";
import { insideLid } from "../rules/zone";
import { COMMANDS, commandKey, keyLabel, MOVE_KEYS } from "./bindings";
import type { SceneLid } from "./types";

// -- what the coach sees ------------------------------------------------------

/** What the board knows this frame. All of it is already on the board; nothing needs the rules. */
export interface ObsInput {
  tick: number;
  /** Your seat is knocked out, or you are watching from your own seat's spectate view. */
  out: boolean;
  alive: boolean;
  x: number;
  y: number;
  hp: number;
  /** The round's maximum health (more than 100 in a tutorial round). */
  maxHp: number;
  gliding: boolean;
  healing: boolean;
  /** A gun is in hand (not the rulebook, not bare hands). */
  gunInHand: boolean;
  /** Rounds in the gun in hand, null when unknown. */
  mag: number | null;
  /** Shared spare ammo, null when unknown. */
  ammo: number | null;
  /** Guns held, 0 to 2. */
  gunsHeld: number;
  heals: number;
  loot: readonly LootEntry[];
  /** Visible tokens, yours included. */
  tokens: readonly { seat: number; x: number; y: number; alive: boolean }[];
  ownSeat: number;
  lid: Pick<SceneLid, "kind" | "damaging" | "rect"> | null;
  /** The lid's stage counter; changes when the lid moves on. */
  lidStage: number;
}

/** What the tips talk about. Plain numbers and flags. */
export interface Obs {
  tick: number;
  /** Knocked out or spectating. */
  out: boolean;
  /** Alive, in the round, taking part. */
  playing: boolean;
  x: number;
  y: number;
  /** Tiles walked since the round began (not counting the glide). */
  walked: number;
  gliding: boolean;
  hp: number;
  /** The round's maximum health. */
  maxHp: number;
  /** Health at or under 60% of `maxHp`. */
  hurt: boolean;
  healing: boolean;
  heals: number;
  gunsHeld: number;
  gunInHand: boolean;
  /** The gun in hand has an empty magazine. */
  magEmpty: boolean;
  /** Spare ammo is known and above zero. */
  hasAmmo: boolean;
  /** Spare ammo is known and zero. */
  ammoOut: boolean;
  /** A gun or rulebook card lies within pick-up reach. */
  cardNear: boolean;
  /** Another living token is within melee range-ish. */
  foeNear: boolean;
  /** The lid hurts and you stand outside the opening. */
  outsideHurt: boolean;
  /** The lid shows its next opening and has not started to move. */
  lidWarn: boolean;
  lidStage: number;
}

/** Things the player did that the obs alone does not show. */
export type CoachEvent =
  | { t: "fire" }
  | { t: "reload" }
  | { t: "swap" }
  | { t: "melee" }
  /** The player took a card from the ground; `kind` is its kind code when known. */
  | { t: "take"; kind?: number };

/** Health fraction at or under which "hurt" tips show. */
export const HURT_FRACTION = 0.6;
/** Tiles walked before the walking tip is done. */
export const WALK_TILES = 3;
/** Token distance counted as "close up" for the melee tip. */
export const FOE_NEAR = 2.5;
/** A card this close can be taken; a little under the rules' reach, like the board's. */
export const CARD_REACH = RULES.pickupReach - 0.1;
/** A step longer than this in one frame is a jump (a new round, a restore), not walking. */
const MAX_STEP = 3;

/**
 * One frame's obs. `prev` is the obs of the frame before (null at the start of a round); it carries
 * what accumulates: distance walked.
 */
export function buildObs(input: ObsInput, prev: Obs | null): Obs {
  const playing = input.alive && !input.out;
  let walked = prev?.walked ?? 0;
  if (prev?.playing && playing && !input.gliding && !prev.gliding) {
    const step = Math.hypot(input.x - prev.x, input.y - prev.y);
    if (step < MAX_STEP) walked += step;
  }
  const maxHp = Math.max(1, input.maxHp, input.hp);

  let cardNear = false;
  let foeNear = false;
  if (playing && !input.gliding) {
    for (const l of input.loot) {
      if (!isGunKind(l[1]) && l[1] !== 6) continue;
      if (Math.hypot(l[2] - input.x, l[3] - input.y) <= CARD_REACH) {
        cardNear = true;
        break;
      }
    }
    for (const t of input.tokens) {
      if (t.seat === input.ownSeat || !t.alive) continue;
      if (Math.hypot(t.x - input.x, t.y - input.y) <= FOE_NEAR) {
        foeNear = true;
        break;
      }
    }
  }
  const lid = input.lid;
  const outsideHurt =
    playing && !input.gliding && lid?.damaging === true && !insideLid(lid.rect, input.x, input.y);
  return {
    tick: input.tick,
    out: input.out,
    playing,
    x: input.x,
    y: input.y,
    walked,
    gliding: input.gliding && input.alive,
    hp: input.hp,
    maxHp,
    hurt: input.hp <= maxHp * HURT_FRACTION,
    healing: input.healing,
    heals: input.heals,
    gunsHeld: input.gunsHeld,
    gunInHand: input.gunInHand,
    magEmpty: input.gunInHand && input.mag === 0,
    hasAmmo: input.ammo !== null && input.ammo > 0,
    ammoOut: input.ammo === 0,
    cardNear,
    foeNear,
    outsideHurt,
    lidWarn: playing && !input.gliding && lid !== null && lid.kind === "warn",
    lidStage: input.lidStage,
  };
}

// -- tips ---------------------------------------------------------------------

export interface Tip {
  id: string;
  touch: string;
  desktop: string;
  /** Names the control to pulse; boxed-in.css maps it to an element via `data-coach`. */
  highlight?: string;
  /** Show this tip now? */
  when(obs: Obs): boolean;
  /** Did the player just do what the tip asks? `prev` is the obs of the frame before. */
  done(prev: Obs, next: Obs, events: readonly CoachEvent[]): boolean;
  /** Tips that carry no action count as done after being on screen this long (ms). */
  ttlMs?: number;
  /** Makes the tip count once per value (for example once per lid stage). */
  scope?(obs: Obs): string;
}

const WASD = ["KeyW", "KeyA", "KeyS", "KeyD"] as const;
/** The movement keys as a player reads them: "W A S D". Every one is in `MOVE_KEYS`. */
export const WASD_TEXT = WASD.filter((code) => MOVE_KEYS.some(([c]) => c === code))
  .map(keyLabel)
  .join(" ");

const key = (id: keyof typeof COMMANDS): string => commandKey(id) ?? "?";
const mouse = (id: keyof typeof COMMANDS): string =>
  COMMANDS[id].mouse === "right" ? "Right click" : "Click";

const has = (events: readonly CoachEvent[], t: CoachEvent["t"]): boolean =>
  events.some((e) => e.t === t);

const stage = (o: Obs): string => String(o.lidStage);
const TIP_TTL_MS = 6000;

/** Highest priority first. */
export const TIPS: readonly Tip[] = [
  {
    id: "out",
    touch: "You're out. Tap to watch another player.",
    desktop: "You're out. Click to watch another player.",
    highlight: "next",
    when: (o) => o.out,
    done: () => false,
    ttlMs: 8000,
  },
  {
    id: "outside",
    touch: "Outside the box! Get back inside the opening.",
    desktop: "Outside the box! Get back inside the opening.",
    highlight: "map",
    when: (o) => o.outsideHurt,
    done: (p, n) => p.outsideHurt && !n.outsideHurt,
    scope: stage,
  },
  {
    id: "glide",
    touch: "You ride in on a card. Tap Hop off to land.",
    desktop: `You ride in on a card. Press ${key("hopOff")} to land.`,
    highlight: "hop",
    when: (o) => o.playing && o.gliding,
    done: (p, n) => p.gliding && !n.gliding,
  },
  {
    id: "heal",
    touch: "You're hurt. Tap the heal slot.",
    desktop: `You're hurt. Press ${key("heal")} to heal.`,
    highlight: "heal",
    when: (o) => o.playing && o.hurt && o.heals > 0 && !o.healing,
    done: (p, n) => p.healing && !n.healing && n.hp > p.hp,
  },
  {
    id: "reload",
    touch: "Empty! Tap Reload.",
    desktop: `Empty! Press ${key("reload")} to reload.`,
    highlight: "reload",
    when: (o) => o.playing && o.magEmpty && o.hasAmmo,
    done: (_p, _n, e) => has(e, "reload"),
  },
  {
    id: "noAmmo",
    touch: "No spare ammo. Walk over ammo cards or take another gun.",
    desktop: "No spare ammo. Walk over ammo cards or take another gun.",
    highlight: "ammo",
    when: (o) => o.playing && o.magEmpty && o.ammoOut,
    done: () => false,
    ttlMs: TIP_TTL_MS,
  },
  {
    id: "card",
    touch: "Tap the card to flip it, tap again to take it.",
    desktop: `Click the card or press ${key("pickUpNearest")} to flip it, again to take it.`,
    highlight: "card",
    when: (o) => o.playing && o.cardNear,
    // Only the cards that are flipped first (a gun or the rulebook); walking over ammo is no lesson.
    done: (p, _n, e) =>
      p.cardNear &&
      e.some(
        (x) =>
          x.t === "take" && x.kind !== undefined && (isGunKind(x.kind) || x.kind === KIND.rulebook),
      ),
  },
  {
    id: "melee",
    touch: "Close up? Tap Melee to swing.",
    desktop: `Close up? ${mouse("melee")} or ${key("melee")} to swing.`,
    highlight: "melee",
    when: (o) => o.playing && o.foeNear,
    done: (_p, _n, e) => has(e, "melee"),
  },
  {
    id: "aim",
    touch: "Drag your right thumb to aim. Pull it far to fire.",
    desktop: "Aim with the mouse. Hold left click to fire.",
    when: (o) => o.playing && o.gunsHeld > 0,
    done: (_p, _n, e) => has(e, "fire"),
  },
  {
    id: "swap",
    touch: "Tap the other gun slot to switch.",
    desktop: `Press ${key("swapGuns")} to switch guns.`,
    highlight: "swap",
    when: (o) => o.playing && o.gunsHeld === 2,
    done: (_p, _n, e) => has(e, "swap"),
  },
  {
    id: "walk",
    touch: "Drag your left thumb to walk. Look for cards.",
    desktop: `Walk with ${WASD_TEXT}. Look for cards.`,
    when: (o) => o.playing && !o.gliding && o.gunsHeld === 0 && o.walked < WALK_TILES,
    done: (_p, n) => n.walked >= WALK_TILES,
  },
  {
    id: "lidWarn",
    touch: "The lid will close. Head for the opening on the map.",
    desktop: "The lid will close. Head for the opening on the map.",
    highlight: "map",
    when: (o) => o.lidWarn,
    done: () => false,
    ttlMs: TIP_TTL_MS,
    scope: stage,
  },
  {
    id: "noBandage",
    touch: "Walk over a bandage card to carry it.",
    desktop: "Walk over a bandage card to carry it.",
    when: (o) => o.playing && o.hurt && o.heals === 0,
    done: () => false,
    ttlMs: TIP_TTL_MS,
  },
];

/** The key a tip is remembered by: its id, plus its scope when it has one. */
export function tipKey(tip: Tip, obs: Obs): string {
  return tip.scope ? `${tip.id}#${tip.scope(obs)}` : tip.id;
}

/**
 * The tip to show: the first (highest priority) whose `when` holds and whose key is not in
 * `completed`. Null when nothing applies.
 */
export function pickTip(
  obs: Obs,
  completed: ReadonlySet<string>,
  tips: readonly Tip[] = TIPS,
): Tip | null {
  for (const tip of tips) {
    if (completed.has(tipKey(tip, obs))) continue;
    if (tip.when(obs)) return tip;
  }
  return null;
}

/**
 * The keys of the tips the player just did, whether or not the tip was on screen (a player who
 * already does it does not need the tip).
 */
export function completedBy(
  prev: Obs,
  next: Obs,
  events: readonly CoachEvent[],
  tips: readonly Tip[] = TIPS,
): string[] {
  const out: string[] = [];
  for (const tip of tips) if (tip.done(prev, next, events)) out.push(tipKey(tip, next));
  return out;
}

// -- display ------------------------------------------------------------------

/** A tip stays on screen at least this long. */
export const MIN_SHOW_MS = 2500;
/** The tick mark of a done tip stays this long. */
export const DONE_MS = 1000;

/** What the board draws. */
export interface CoachView {
  tip: Tip;
  /** The player did it: show the tick mark. */
  done: boolean;
}

interface Shown {
  tip: Tip;
  key: string;
  since: number;
  doneAt: number | null;
}

/**
 * The coach for one round. `update` is called every frame while the round runs (tips on or off,
 * so that what the player did stays counted) and returns what to show, or null.
 */
export interface Coach {
  update(
    input: ObsInput | null,
    events: readonly CoachEvent[],
    now: number,
    tips?: readonly Tip[],
  ): CoachView | null;
  /** A new round: forget everything. */
  reset(): void;
}

export function createCoach(): Coach {
  let prev: Obs | null = null;
  let completed = new Set<string>();
  let shown: Shown | null = null;

  return {
    reset() {
      prev = null;
      completed = new Set();
      shown = null;
    },
    update(input, events, now, tips = TIPS) {
      if (!input) {
        shown = null;
        return null;
      }
      const next = buildObs(input, prev);
      if (prev) for (const k of completedBy(prev, next, events, tips)) completed.add(k);
      prev = next;

      if (shown) {
        const s = shown;
        if (s.doneAt === null && completed.has(s.key)) s.doneAt = now;
        const age = now - s.since;
        // Ttl tips count as done once they were on screen long enough.
        if (s.tip.ttlMs !== undefined && age >= s.tip.ttlMs && s.doneAt === null) {
          completed.add(s.key);
          shown = null;
        } else if (s.doneAt !== null) {
          if (now - s.doneAt >= DONE_MS && age >= MIN_SHOW_MS) shown = null;
        } else if (age >= MIN_SHOW_MS && !s.tip.when(next)) shown = null;
        else if (age >= MIN_SHOW_MS) {
          // Still applies, but something more urgent may have come up.
          const better = pickTip(next, completed, tips);
          if (better && better !== s.tip && tips.indexOf(better) < tips.indexOf(s.tip))
            shown = null;
        }
      }
      if (!shown) {
        const tip = pickTip(next, completed, tips);
        if (tip) shown = { tip, key: tipKey(tip, next), since: now, doneAt: null };
      }
      return shown ? { tip: shown.tip, done: shown.doneAt !== null } : null;
    },
  };
}
