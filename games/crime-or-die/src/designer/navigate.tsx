/**
 * Navigate on the phone: the way along the streets to a place, a friend, or a spot of your own on the map (rows 281,
 * 282). The way itself is on both maps, and under the minimap it says how far it still is.
 */
import { useEffect, useMemo, useState } from "react";
import { Guide } from "../play/guide";
import { farText, spotOf } from "../play/places";
import type { World } from "../play/world";
import { PlaceList } from "./placelist";

/** Milliseconds between two looks at where they are, and how many houses it works out meanwhile. */
const [EVERY, HOUSES] = [120, 4];
/** Seconds it goes on saying that they are there. */
const SAYS = 5;

/** What there is to say about where they go. */
export interface Going {
  name: string;
  /** How far it still is. */
  far: string;
  /** It is over: they are there, or the friend they went to left the city. */
  end: "there" | "gone" | null;
}

/** Leads whoever plays, as long as the page is there. */
export function useGuide(world: World | null): { guide: Guide | null; going: Going | null } {
  const guide = useMemo(() => world && new Guide(world), [world]);
  const [going, setGoing] = useState<Going | null>(null);
  useEffect(() => {
    if (!guide || !world) return;
    let [until, last] = [0, guide.news];
    const timer = setInterval(() => {
      const now = performance.now() / 1000;
      world.explore(HOUSES);
      guide.look(now);
      const { goal, news, metres } = guide;
      if (news !== last) [until, last] = [now + SAYS, news];
      let next: Going | null = null;
      if (goal) next = { name: goal.name, far: farText(metres), end: null };
      else if (news && now < until) next = { name: news.name, far: "", end: news.why };
      setGoing((old) =>
        old?.name === next?.name && old?.far === next?.far && old?.end === next?.end ? old : next,
      );
    }, EVERY);
    return () => clearInterval(timer);
  }, [guide, world]);
  return { guide, going };
}

/** What it says about it: "1.2 km", "You are there", "Left the city". */
export const goingText = ({ far, end }: Going): string =>
  end === "there" ? "You are there" : end === "gone" ? "Left the city" : far;

export function Navigate({
  world,
  guide,
  going,
  close,
  openMap,
}: {
  world: World;
  guide: Guide;
  going: Going | null;
  close: () => void;
  openMap: () => void;
}) {
  const [sorry, setSorry] = useState<string | null>(null);
  const under = going && !going.end;
  return (
    <>
      {under ? (
        <div className="cod-under-way">
          <p>
            <small>On the way to</small>
            <b>{going.name}</b>
            <span>{going.far}</span>
          </p>
          <button type="button" onClick={() => guide.stop()}>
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
        pick={(p) => {
          const spot = spotOf(world, p.id);
          if (!spot) return setSorry(`${p.name} is not in this city`);
          guide.go({ name: p.name, ...spot });
          close();
        }}
      />
    </>
  );
}
