/**
 * Navigate on the phone: the way along the streets to a place, a friend, or a spot of your own on the map (rows 281,
 * 282). The way itself is on both maps. Also what leads somebody at all, for this app and for Transit: `useGuide`.
 */
import { useEffect, useMemo, useState } from "react";
import type { Goal, News } from "../play/goal";
import { Guide, Waypoint } from "../play/guide";
import { farText } from "../play/placewords";
import type { World } from "../play/world";
import { PlaceList } from "./placelist";

/** Milliseconds between two looks at where they are, and how many houses it works out meanwhile. */
const [EVERY, HOUSES] = [120, 4];
/** Seconds it goes on saying that they are there, and what it says when it is over. */
const SAYS = 5;
const ENDED: Readonly<Record<News["why"], string>> = {
  there: "You are there",
  gone: "Left the city",
  taken: "Somebody has it now",
};

/** What there is to say under the minimap about where they go. */
export interface Going {
  /** Which app leads them. */
  by: "navigate" | "transit";
  title: string;
  about: string;
  /** Of the line they take. */
  colour?: string;
  /** It is over: they are there, or the friend or the bag they went to is gone. */
  end: "there" | "gone" | null;
}
/** Everything that leads somebody. Only one app does so at a time. */
export interface Leads {
  guide: Guide;
  /** The trip with trams and trains: see `Transit.plans` of who plays. */
  transit: ReturnType<World["transit"]["plans"]>;
  /** Their own pin on the maps. Nothing leads there. */
  waypoint: Waypoint;
  going: Going | null;
  /** Goes there with this app, and forgets where they went before. */
  go: (by: Going["by"], goal: Goal) => void;
  stop: () => void;
}

/** What there is to say while a trip leads them. Null: it does not. An app has this, as `says`. */
export type Says = (world: World, transit: Leads["transit"], guide: Guide) => Going | null;

const same = (a: Going | null, b: Going | null) =>
  a?.title === b?.title && a?.about === b?.about && a?.by === b?.by && a?.end === b?.end;

/** Leads whoever plays, as long as the page is there. `says`: always the same function. */
export function useGuide(world: World | null, says: Says | undefined): Leads | null {
  const own = useMemo(() => {
    if (!world) return null;
    const guide = new Guide(world);
    const transit = world.transit.plans(guide);
    const waypoint = new Waypoint(world);
    return {
      guide,
      transit,
      waypoint,
      go: (by: Going["by"], goal: Goal) => {
        waypoint.set(null);
        // This stops the guide as well.
        transit.stop();
        if (by === "transit") transit.go(goal);
        else guide.go(goal);
      },
      stop: () => transit.stop(),
    };
  }, [world]);
  const [going, setGoing] = useState<Going | null>(null);
  useEffect(() => {
    if (!own || !world) return;
    const { guide, transit, waypoint } = own;
    let [until, last] = [0, guide.news];
    let by: Going["by"] = "navigate";
    world.lead = (goal) => own.go("navigate", goal);
    world.mark = (goal) => waypoint.set(goal);
    const timer = setInterval(() => {
      const now = performance.now() / 1000;
      world.explore(HOUSES);
      guide.look(now);
      transit.look(now);
      waypoint.look();
      const { goal } = guide;
      const news = transit.news ?? guide.news;
      if (news !== last) [until, last] = [now + SAYS, news];
      let next = says?.(world, transit, guide) ?? null;
      if (next) by = "transit";
      else if (goal) {
        by = "navigate";
        next = { by, title: farText(guide.metres), about: goal.name, end: null };
      } else if (news && now < until) {
        const end = news.why === "there" ? "there" : "gone";
        next = { by, title: ENDED[news.why], about: news.name, end };
      }
      setGoing((old) => (same(old, next) ? old : next));
    }, EVERY);
    return () => {
      clearInterval(timer);
      [world.lead, world.mark] = [null, null];
    };
  }, [own, world, says]);
  return useMemo(() => own && { ...own, going }, [own, going]);
}

export function Navigate({
  world,
  leads: { guide, transit, going, go, stop },
  close,
  openMap,
}: {
  world: World;
  leads: Leads;
  close: () => void;
  openMap: () => void;
}) {
  const [sorry, setSorry] = useState<string | null>(null);
  const under = guide.goal !== null && transit.goal === null;
  return (
    <>
      {under ? (
        <div className="cod-under-way">
          <p>
            <small>On the way to</small>
            <b>{guide.goal?.name}</b>
            <span>{going?.title}</span>
          </p>
          <button type="button" onClick={stop}>
            Stop
          </button>
        </div>
      ) : (
        <p className="cod-app-note">Pick where to go. The pink line on the map leads you there.</p>
      )}
      <button type="button" className="cod-pick-spot" onClick={openMap}>
        {under ? "See it on the map" : "Pick a spot on the map"}
      </button>
      {sorry && (
        <p className="cod-app-note" role="status">
          {sorry}
        </p>
      )}
      <PlaceList
        world={world}
        pick={(p, where) => {
          const spot = where();
          if (!spot) return setSorry(`${p.name} is not in this city`);
          go("navigate", { name: p.name, ...spot });
          close();
        }}
      />
    </>
  );
}
