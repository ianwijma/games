/**
 * Their own three jobs of today on the screen (row 50): the app that shows them, and one line at the top as long as they are in
 * the middle of one. The rules are in `play/hitlist.ts`.
 */
import "./wanted.css";
import type { ReactElement } from "react";
import { useBeat } from "../designer/beat";
import { countdown } from "../designer/clock";
import { moneyText } from "../designer/moneytext";
import type { Goal } from "../play/goal";
import { cargoOf, goalOf, type Hit, type HitKind, saysOf } from "../play/hitlist";
import { farText } from "../play/placewords";
import type { World } from "../play/world";
import type { RoomPage } from "./page";
import { Picture } from "./wanted";

const PICTURES: Record<Exclude<HitKind, "wreck">, ReactElement> = {
  // A box with tape on it.
  parcel: (
    <path fillRule="evenodd" d="M3 3h18v5H3zM4 9.500h16V21H4zM10.500 9.500v5l1.500-1 1.500 1v-5z" />
  ),
  boat: (
    <path d="M1.500 13.500h21l-3 6.500H5zM11 2.500h2v9.500h-2zM14.200 4l5.300 7.500h-5.300zM9.800 6v5.500H5.500z" />
  ),
  // The front of a shop.
  store: (
    <path
      fillRule="evenodd"
      d="M3 3h18l1.500 6a2.800 2.800 0 0 1-2.500 2V21H4V11a2.800 2.800 0 0 1-2.500-2zM6 12.500v5h6v-5zm8 0V21h3.500v-8.500z"
    />
  ),
  // A cup, and what comes out of it is a leaf.
  supply: (
    <path
      fillRule="evenodd"
      d="M12 1c3 3 3 6 0 9-3-3-3-6 0-9zM5 3.500c3 .5 4.700 2.500 5 6-3-.5-5-2.500-5-6zM19 3.500c-3 .5-4.700 2.500-5 6 3-.5 5-2.500 5-6zM3 12h15v1.500h1a3.500 3.500 0 0 1 0 7h-1.600a5 5 0 0 1-4.400 2.500H8a5 5 0 0 1-5-5zM18 15.500v3h1a1.500 1.500 0 0 0 0-3z"
    />
  ),
  // One of the lights at the top of the screen, with its beams.
  escape: (
    <path d="M5.500 16.500a6.500 6.500 0 0 1 13 0zM3 18h18v3H3zM11 3h2v4.500h-2zM3.300 6.700l1.500-1.400 3 3.200-1.400 1.400zM20.700 6.700l-1.500-1.400-3 3.200 1.400 1.400z" />
  ),
};

/** What that part of town is called, and the island when it is another one than they are on. */
function placeOf({ flow, hero }: World, x: number, y: number): string {
  const { finder } = flow;
  const [there, here] = [finder.areaAt(x, y, true), finder.areaAt(hero.x, hero.y, true)];
  if (!there) return "the waterside";
  const abroad = here !== null && there.island !== here.island;
  return abroad ? `${there.name} on ${there.island}` : there.name;
}

/** What to do for it, or how it stands. */
function stepOf(hit: Hit, world: World, now: number): string {
  const { kind, state, to, seconds = 0, until, x, y } = hit;
  if (state === "done") return "Done.";
  if (kind === "escape") {
    return state === "on" ? "Lose them all, on your feet." : "Get four lights. Then lose them all.";
  }
  const goal = goalOf(hit) as Goal;
  const far = farText(Math.hypot(goal.x - world.hero.x, goal.y - world.hero.y));
  const here = placeOf(world, x, y);
  if (kind === "wreck") return `Parked in ${here}, ${far} away.`;
  if (kind === "store") return `In ${here}, ${far} away. Empty the till with a gun.`;
  const there = to ? placeOf(world, ...to) : "";
  const left = countdown(state === "on" ? until - now : seconds);
  if (kind === "supply") {
    return state === "on"
      ? `To ${there}, ${far} away. With police lights you throw it away.`
      : `In ${here}, ${far} away. Then to ${there}, without any police.`;
  }
  if (kind === "boat") {
    return state === "on"
      ? `To ${there} by boat, ${far} away.`
      : `At a pier in ${here}, ${far} away. Then to ${there} by boat.`;
  }
  return state === "on"
    ? `To ${there}, ${far} away. ${left} left.`
    : `In ${here}, ${far} away. Then you have ${left} to reach ${there}.`;
}

/** The app: three cards. */
export function YourHits({
  hits,
  days,
  page,
  lead,
}: {
  hits: readonly Hit[];
  /** There are days, so new ones come in the morning. */
  days: boolean;
  page: RoomPage | null;
  lead: (goal: Goal) => void;
}) {
  useBeat();
  const world = page?.world;
  if (!world || hits.length === 0) return <p>Nothing yet. Look again in a moment.</p>;
  // What is done goes to the end.
  const list = [...hits].sort((a, b) => Number(a.state === "done") - Number(b.state === "done"));
  const done = hits.filter((h) => h.state === "done").length;
  return (
    <div className="cod-wants" data-hits>
      <p>
        {done === hits.length
          ? days
            ? "All done. New ones in the morning."
            : "All done. New ones in a minute."
          : "These are only for you."}
      </p>
      {list.map((hit) => {
        const { kind, name = "", colour = [200, 200, 200], pays, state } = hit;
        const { title, about } = saysOf(hit);
        const goal = goalOf(hit);
        return (
          <article
            key={`${kind} ${hit.x} ${hit.y} ${hit.text}`}
            data-sold={state === "done" || undefined}
            data-on={state === "on" || undefined}
          >
            {kind === "wreck" ? (
              <Picture name={name} colour={colour} />
            ) : (
              <svg className="cod-hit-art" viewBox="0 0 24 24" aria-hidden="true">
                {PICTURES[kind]}
              </svg>
            )}
            <div>
              <h3>{title}</h3>
              <b>{moneyText(pays)}</b>
            </div>
            <p>{stepOf(hit, world, page.now)}</p>
            {state !== "done" && <p data-says>“{about}”</p>}
            {goal && (
              <button type="button" onClick={() => lead(goal)}>
                Show me the way
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}

/** Seconds left from which on the line warns. */
const HURRY = 20;
/** What they are in the middle of. The one with a clock first. */
export function HitLine({ page }: { page: RoomPage }) {
  useBeat();
  const { world } = page;
  const on = world?.hits.filter((h) => h.state === "on") ?? [];
  const hit = on.find((h) => h.seconds !== undefined) ?? on[0];
  if (!world || !hit) return null;
  const { kind, to, pays, until, name = "" } = hit;
  const left = until - page.now;
  const where = kind === "supply" ? name : to ? placeOf(world, ...to) : "";
  const line = to ? `Bring ${cargoOf(hit)} to ${where}` : "Lose the police";
  const ways: Partial<Record<HitKind, string>> = {
    ...{ parcel: `${countdown(left)} left`, boat: "By boat", supply: "No police" },
  };
  const about = ways[kind] ?? "All of them";
  return (
    <section
      className="cod-job cod-errand"
      data-hurry={(kind === "parcel" && left < HURRY) || undefined}
      aria-label="Your hit list"
    >
      <p>
        <strong>{line}</strong>
        <span>
          {about}, {moneyText(pays)}
        </span>
      </p>
    </section>
  );
}
