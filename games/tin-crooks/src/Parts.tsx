"use client";
import { COLOURS, everybody } from "@games/race";
import type { CSSProperties } from "react";
import { HOPELESS, standing, type View } from "./game";
import { colourOf, inkOn } from "./look";
import type { Hud } from "./play";
import { crook, dollars, percent, short, whoText } from "./words";

/** So many turns fit in the bar of a spring: a few more than any spring can take. */
const FULL = 23;

/** Where everybody is on the way to the car: the picture never shows all of it. */
export function Way({ hud, who }: { hud: Hud; who: number | null }) {
  const { poses, cop, stage } = hud;
  const length = Math.max(1, hud.length);
  const at = (cell: number) =>
    ({ "--at": Math.max(0, Math.min(1, cell / length)) }) as CSSProperties;
  return (
    <div className="tc-way" aria-hidden="true" data-still={stage === "bet" || undefined}>
      {hud.traps.map((cell) => (
        <u key={cell} style={at(cell)} />
      ))}
      <span style={at(cop)} data-cop>
        <i />
      </span>
      {everybody.map((lane) => (
        <span key={lane} style={at(poses[lane]?.cell ?? 0)} data-mine={lane === who || undefined}>
          <i style={{ background: COLOURS[lane] }} />
        </span>
      ))}
    </div>
  );
}

/** How tight your spring is, and what that means. */
export function SpringBar({
  spring,
  broke = false,
  runs,
}: {
  spring: NonNullable<Hud["spring"]>;
  broke?: boolean;
  runs: boolean;
}) {
  const says = (() => {
    if (broke) return "It broke: you leave late";
    if (spring.strain > 0.8) return "It is about to break";
    if (spring.strain > 0) return "It creaks";
    if (spring.turns >= 3) return "";
    return runs ? "Almost empty: wind it" : "Empty";
  })();
  return (
    <div className="tc-spring">
      <i style={{ transform: `scaleX(${Math.min(1, spring.turns / FULL)})` }} />
      <b>{says}</b>
    </div>
  );
}

/** One crook as a button: how often it wins from here, and what it brings. */
export function Tile({
  lane,
  chosen,
  waits = false,
  caught,
  chance,
  pays,
  others = [],
  crowd = false,
  names = [],
  lit = false,
  onTap,
}: {
  lane: number;
  chosen: boolean;
  waits?: boolean;
  caught: boolean;
  chance: number | null;
  pays: number | null;
  others?: readonly number[];
  /** Whether you can see who else has this one. */
  crowd?: boolean;
  names?: readonly string[];
  /** This is the one to tap now. */
  lit?: boolean;
  onTap(): void;
}) {
  const dead = caught || (chance !== null && chance < HOPELESS);
  const says = [
    crook(lane),
    ...(caught ? ["caught"] : chance === null ? [] : [percent(chance)]),
    ...(pays !== null && !dead ? [`brings ${dollars(pays)}`] : []),
    ...(others.length > 0 ? [`also of ${whoText(others.map((s) => names[s] ?? ""))}`] : []),
  ].join(", ");
  return (
    <button
      type="button"
      className={lit ? "tc-tile tc-lit" : "tc-tile"}
      style={{ "--c": COLOURS[lane] } as CSSProperties}
      aria-label={says}
      aria-pressed={chosen}
      data-lane={lane}
      data-waits={waits || undefined}
      data-caught={caught || undefined}
      // As soon as a finger is there: in a race every moment counts.
      onPointerDown={onTap}
      onClick={(e) => e.detail === 0 && onTap()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="tc-name">{crook(lane)}</span>
      {caught ? <b>✕</b> : chance !== null && <b>{percent(chance)}</b>}
      {pays !== null && !dead && <small>{short(pays)}</small>}
      {/* It is there without anybody too, or the numbers would jump up and down. */}
      {crowd && (
        <span className="tc-who">
          {others.slice(0, others.length > 3 ? 2 : 3).map((s) => (
            <Token key={s} seat={s} name={names[s] ?? "?"} />
          ))}
          {others.length > 3 && <em>+{others.length - 2}</em>}
        </span>
      )}
    </button>
  );
}

function Token({ seat, name }: { seat: number; name: string }) {
  const colour = colourOf(seat);
  return (
    <span className="tc-token" style={{ background: colour, color: inkOn(colour) }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** What the race brought: who got away, the best of the room, and you. */
export function Brought({
  view,
  names,
  seat,
}: {
  view: View;
  names: readonly string[];
  seat: number;
}) {
  const { places, caught, gains, tickets, config } = view;
  const first = places[0] ?? 0;
  const none = caught.length === everybody.length;
  const list = standing(gains).filter((s) => (gains[s] ?? 0) > 0);
  const best = list.slice(0, 4);
  if (!best.includes(seat)) best.push(seat);
  const had = (s: number) => {
    const ticket = tickets[s];
    if (!ticket) return "";
    if (ticket.who === null) return "took the money";
    const jumps = config.mode === "jump" && ticket.jumps > 0 ? "jumped to " : "";
    const cop = caught.includes(ticket.who) ? ", caught" : "";
    return `${jumps}${crook(ticket.who)}${cop}`;
  };
  return (
    <>
      <h2 className="tc-first">{none ? "The cop has them all" : `${crook(first)} gets away!`}</h2>
      <ol className="tc-gains" aria-label="What this race brought">
        {best.map((s) => (
          <li key={s} data-you={s === seat || undefined}>
            <Token seat={s} name={names[s] ?? "?"} />
            <span>
              {s === seat ? "You" : names[s]}
              <small>{had(s)}</small>
            </span>
            <b>{(gains[s] ?? 0) > 0 ? `+${dollars(gains[s] ?? 0)}` : "$0"}</b>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Everybody, the best first. */
export function Everybody({
  money,
  names,
  seat,
}: {
  money: readonly number[];
  names: readonly string[];
  seat: number;
}) {
  return (
    <ol className="tc-standing">
      {standing(money).map((s, k) => (
        <li key={s} data-you={s === seat || undefined}>
          <span>{k + 1}</span>
          <Token seat={s} name={names[s] ?? "?"} />
          {s === seat ? "You" : names[s]}
          <b>{dollars(money[s] ?? 0)}</b>
        </li>
      ))}
    </ol>
  );
}
