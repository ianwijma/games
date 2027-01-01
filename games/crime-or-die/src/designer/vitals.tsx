/**
 * How the player is doing, as the whole screen knows it: the bar, the red edge when something hurts, and what the big button does for as
 * long as they hold it. What they see while they lie there or in a bed: `features/health/hud.tsx`.
 */
import { useRef } from "react";
import { BESIDE, type Condition, FULL, PATCH_TIME } from "../people/health";
import { carOf } from "../play/guest";
import type { World } from "../play/world";

export interface Vitals {
  health: number;
  armour: number;
  condition: Condition;
  /** Seconds left for help, or until they wake up. */
  left: number;
  /** Goes up with every blow. */
  blows: number;
  /** What they lost on the way to the hospital. */
  lost: number;
  /**
   * What the big button does for as long as they hold it, for a thumb and beside a key, and how far that is, from 0 to 1: the
   * friend beside them needs help, or a door has to be forced.
   */
  holds: { short: string; label: string; part: number } | null;
  /** Who helps them up now. */
  helper: string | null;
  /** The bed of a hospital they lie in: whose it is, and seconds until they are patched up. Null: they only woke up. */
  bed: { of: string; left: number | null } | null;
  /** They walk around in there in a gown, or in the suit of a cell. */
  gown: World["gown"];
  /** An officer has them, and it is not an ambulance that they wait for. */
  arrested: boolean;
  /** They went down with so much heat that they wake up in the prison. */
  sentenced: boolean;
  /** The police kept their cash. In the prison they are somebody who was shot down, so then it still lies there. */
  kept: boolean;
  /** How often they woke up in a hospital or a cell. */
  woke: number;
  /** What they did in the life that just ended. */
  bill: World["bill"];
}

/** Not down, and not in a bed of a hospital. */
export const isAwake = (v: Vitals | undefined): boolean => v?.condition === "up" && !v.bed;

/** What the button says at a till, with a gun in their hands: what it does, and then what is in the bag already. */
function tillOf(world: World): Vitals["holds"] {
  const { holdup } = world;
  const here = holdup ?? world.tillHere();
  if (!here) return null;
  const { name } = here.till.title;
  if (!holdup) return { short: "Hold up", label: `Hold to empty the till of ${name}`, part: 0 };
  const { much, part } = holdup;
  const got = `$${Math.round(much * part).toLocaleString("en")}`;
  return { short: got, label: `${got} in the bag. Let go to run`, part };
}

/** The same at a door of a hotel, and in a room that is not theirs. */
function breakOf(world: World): Vitals["holds"] {
  const { breaking } = world;
  const here = breaking ?? world.breakHere();
  if (!here) return null;
  const part = breaking?.part ?? 0;
  const { number } = here.lock;
  return here.what === "lock"
    ? { short: "Pick lock", label: `Hold to pick the lock of room ${number}, without noise`, part }
    : { short: "Search", label: `Hold to go through room ${number}`, part };
}

export function vitalsOf(world: World): Vitals {
  const { vitals, hero, lost, tending, inBed, gown, arrested, woke, job, bill } = world;
  const patient = world.patient();
  const { health, armour, condition, left, blows } = vitals;
  const helper =
    condition === "down"
      ? world.friends.find(
          (f) => f.state === "help" && Math.hypot(f.x - hero.x, f.y - hero.y) < BESIDE * 1.5,
        )
      : undefined;
  return {
    ...{ health, armour, condition, left, blows, lost },
    holds: patient
      ? {
          ...{ short: "Hold to help", label: `Hold to help ${patient.name} up` },
          part: tending ? Math.min(1, tending.t / world.aids) : 0,
        }
      : job?.work && !carOf(hero)
        ? {
            // "Hold to open", or whatever else it is.
            ...{ short: `Hold to ${job.work.split(" ")[0]}`, label: `Hold to ${job.work}` },
            part: job.part,
          }
        : (tillOf(world) ?? breakOf(world)),
    helper: helper?.name ?? null,
    bed: inBed && {
      of: inBed.shop.unit.title.name,
      left: inBed.mends === null ? null : Math.max(0, PATCH_TIME - inBed.t),
    },
    gown,
    arrested,
    sentenced: world.sentenced,
    kept: arrested || (gown === "suit" && world.inside?.unit.mall?.civic?.site.what === "police"),
    woke,
    bill,
  };
}

const HEART = "M12 21 3.4 12.4a5.6 5.6 0 0 1 8-7.9l.6.6.6-.6a5.6 5.6 0 0 1 8 7.9z";
const SHIELD = "M12 2 4 5v6.5c0 5 3.4 8.6 8 10.5 4.6-1.9 8-5.5 8-10.5V5z";

/** Blue armour over red health, as drawn in `mockups/screen-hud-portrait.webp`. */
export function HealthBar({ v }: { v: Vitals }) {
  const [health, armour] = [Math.ceil(v.health), Math.ceil(v.armour)];
  return (
    <div className="cod-vitals" data-low={health < 25 || undefined}>
      {/* For who does not see the bar. */}
      <meter min={0} max={FULL} value={health} aria-label="Health" />
      <meter min={0} max={FULL} value={armour} aria-label="Armour" />

      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={HEART} />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden="true" data-armour={armour > 0 || undefined}>
        <path d={SHIELD} />
      </svg>
      <span>
        <i style={{ scale: `${v.health / FULL} 1` }} />
        <b style={{ scale: `${v.armour / FULL} 1` }} />
      </span>
    </div>
  );
}

/** Milliseconds between two flashes: never more than three in a second, for who cannot stand that. */
const APART = 400;
/** The edge of the screen is red for a moment. */
export function Hurt({ v }: { v: Vitals }) {
  const shown = useRef({ blows: v.blows, flash: 0, at: 0 });
  const { current: s } = shown;
  const now = performance.now();
  if (v.blows !== s.blows && now - s.at > APART) {
    Object.assign(s, { blows: v.blows, flash: s.flash + 1, at: now });
  }
  const low = (v.condition !== "up" && !v.arrested) || v.health < 25;
  return (
    <>
      {low && <div className="cod-hurt" data-low aria-hidden="true" />}
      {/* Another key is another flash, so it begins again. */}
      {s.flash > 0 && <div className="cod-hurt" key={s.flash} aria-hidden="true" />}
    </>
  );
}
