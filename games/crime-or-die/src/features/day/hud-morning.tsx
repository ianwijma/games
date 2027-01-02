/**
 * Before a day begins, and before somebody who roams free comes in: the whole city from above, and the safehouses to
 * begin at. As drawn in `mockups/morning.webp`, option B (rows 305 and 306): only the map, and a card for the one you
 * tapped. With a quota that is a vote of the team, and else everybody says it for themselves.
 */
import type { PlayerId } from "@games/game";
import { useEffect, useMemo, useRef, useState } from "react";
import { countdown } from "../../designer/clock";
import { attachHands } from "../../designer/hands";
import { moneyText } from "../../designer/moneytext";
import { BigMap } from "../../draw/bigmap";
import { Squares } from "../../draw/squares";
import { zoneLabel } from "../../map/inland";
import { homesOf } from "../../play/homes";
import { farText } from "../../play/placewords";
import { type Run, VOTE } from "../../play/run";
import type { World } from "../../play/world";
import type { RoomPage } from "../../room/page";
import { bankDoor } from "../../shops/bank";

/** Pixels from a safehouse to a finger that still means it, and milliseconds between two pictures. */
const [FINGER, IDLE] = [44, 100];
/** Pixels between the names of friends who stand at the same spot, how close that is, and how high a number is. */
const [LINE, BESIDE, TALL] = [21, 50, 56];

interface Home {
  x: number;
  y: number;
  name: string;
  /** The kind of district, and the island. */
  about: string;
  /** How far the first things are that you need. */
  near: string;
}
function homesIn(world: World): Home[] {
  const { flow, banks, dealers } = world;
  const doors = banks.map(bankDoor);
  const shops = dealers.all.filter((d) => d.front).map((d) => [d.x, d.y] as const);
  return homesOf(flow.city).map(({ x, y }) => {
    const area = flow.finder.areaAt(x, y);
    const closest = (what: string, all: readonly (readonly [number, number])[]) => {
      const far = Math.min(...all.map(([ax, ay]) => Math.hypot(ax - x, ay - y)));
      return Number.isFinite(far) ? [`${what} ${farText(far)}`] : [];
    };
    return {
      ...{ x, y, name: area?.name ?? "Safehouse" },
      about: area
        ? `${zoneLabel(area.zone, area.inland)}, ${area.inland ? "in" : "on"} ${area.island}`
        : "",
      near: [...closest("Bank", doors), ...closest("chop shop", shops)].join(" · "),
    };
  });
}

/** Seconds left, on the clock of the city. */
function Clock({ page, until }: { page: RoomPage; until: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  // The picture is a moment behind the owner's device, so at first there would be more than all of it.
  const left = Math.min(VOTE, Math.max(0, until - page.now));
  return <time>{countdown(Number.isNaN(left) ? 0 : left)}</time>;
}

export function Morning({
  page,
  world,
  run,
  me,
  here,
  colour,
  pick,
  begin,
}: {
  page: RoomPage;
  world: World;
  /** Null: they roam free. */
  run: Run | null;
  me: PlayerId | null;
  /** Who is connected now, and whether their device is in the city yet. */
  here: readonly { id: PlayerId; name: string; there: boolean }[];
  colour: (id: string) => string;
  /** With a quota: their vote. */
  pick: (place: number) => void;
  /** Who roams free: they come in there. */
  begin: (place: number) => void;
}) {
  const homes = useMemo(() => homesIn(world), [world]);
  /** What they tapped. With a quota that is their vote at once, and the town says it back a moment later. */
  const [tapped, setTapped] = useState<number | null>(homes.length === 1 ? 0 : null);
  const choose = useRef((_n: number) => {});
  choose.current = (n) => {
    setTapped(n);
    if (run) pick(n);
  };
  const canvas = useRef<HTMLCanvasElement>(null);
  const pins = useRef<(HTMLButtonElement | null)[]>([]);
  const friends = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext("2d");
    if (!el || !c) return;
    const { city } = world.flow;
    const big = new BigMap(city, new Squares(city));
    const { x0, y0, x1, y1 } = big.bounds;
    Object.assign(big.camera, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, height: Infinity });
    let [next, soon, last] = [0, true, 0];
    const loop = (now: number) => {
      next = requestAnimationFrame(loop);
      if (!soon && now - last < IDLE) return;
      last = now;
      const [wide, high] = [el.clientWidth, el.clientHeight];
      if (wide === 0 || high === 0) return;
      const dense = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(wide * dense), Math.round(high * dense)];
      if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
      soon = big.draw(c, [wide, high], dense, null, [], false);
      const put = (tag: HTMLElement, px: number, py: number, up: string) => {
        tag.style.translate = `calc(${px.toFixed(1)}px - 50%) calc(${py.toFixed(1)}px${up})`;
      };
      // The number stands above its spot, and friends below theirs. So nobody at a safehouse is hidden.
      homes.forEach(({ x, y }, n) => {
        const pin = pins.current[n];
        if (!pin) return;
        const [px, py] = big.toScreen(x, y);
        // At the top of the map there is no room above it.
        const below = py < TALL;
        pin.toggleAttribute("data-below", below);
        put(pin, px, py, below ? " + 6px" : " - 100% - 6px");
      });
      const taken: [number, number][] = [];
      for (const tag of [...(friends.current?.children ?? [])] as HTMLElement[]) {
        const mate = page.mate(tag.dataset.player ?? "");
        tag.hidden = !mate;
        if (!mate) continue;
        const [px, py] = big.toScreen(mate.x, mate.y);
        const row = taken.filter(([ax, ay]) => Math.hypot(ax - px, ay - py) < BESIDE).length;
        taken.push([px, py]);
        put(tag, px, py + row * LINE, " - 7px");
      }
    };
    next = requestAnimationFrame(loop);
    // With another size of the window the old picture would be squeezed until the next look.
    const sized = new ResizeObserver(() => {
      soon = true;
    });
    sized.observe(el);
    const stop = attachHands(
      el,
      big,
      () => {
        big.stay();
        soon = true;
      },
      (px, py) => {
        const far = homes.map(({ x, y }) => {
          const [hx, hy] = big.toScreen(x, y);
          // Somewhere on the number, or on the spot below it.
          return Math.hypot(hx - px, hy - 16 - py);
        });
        const least = Math.min(...far);
        if (least < FINGER) choose.current(far.indexOf(least));
      },
      () => false,
    );
    return () => {
      cancelAnimationFrame(next);
      sized.disconnect();
      stop();
    };
  }, [page, world, homes]);

  const votes = (n: number) => (run ? here.filter(({ id }) => run.picks[id] === n) : []);
  const mine = run && me !== null ? (run.picks[me] ?? tapped) : tapped;
  const others = here.filter((p) => p.id !== me);
  const away = others.filter((p) => !p.there).map((p) => p.name);
  const says = !run
    ? others.length > away.length
      ? "Tap a safehouse. Your friends are on the map"
      : "Tap a safehouse on the map"
    : away.length > 0 && run.until === 0
      ? `Waiting for ${away.join(" and ")}`
      : here.length > 1
        ? "Most votes wins. With a tie the owner's vote counts"
        : "Tap a safehouse, and the day begins there";
  const title = run ? `Day ${run.day}` : "Welcome";
  return (
    <div className="cod-morning" role="dialog" aria-label={`${title}: where do you begin?`}>
      <header>
        <h2>{title}</h2>
        <p>Where do you begin?{run && ` Quota ${moneyText(run.quota)}`}</p>
        {run && run.until > 0 && <Clock page={page} until={run.until} />}
      </header>
      <div className="cod-morning-map">
        <canvas ref={canvas} role="img" aria-label="Map of the whole city" />
        {/* With a vote they are all at the same spot still. */}
        <div className="cod-morning-friends" ref={friends}>
          {(run ? [] : others).map(({ id, name }) => (
            <span key={id} data-player={id} style={{ color: colour(id) }} hidden>
              <i /> {name}
            </span>
          ))}
        </div>
        {homes.map(({ name, about, x, y }, n) => (
          <button
            key={`${x} ${y}`}
            type="button"
            className="cod-home"
            aria-pressed={mine === n}
            aria-label={`${n + 1}. ${name}. ${about}. ${votes(n).length} votes`}
            ref={(el) => {
              pins.current[n] = el;
            }}
            onClick={() => choose.current(n)}
          >
            {n + 1}
            {votes(n).map(({ id }) => (
              <i key={id} style={{ background: colour(id) }} />
            ))}
          </button>
        ))}
      </div>
      <footer>
        {/* All of them on top of each other, and only theirs in sight. So this is always as high as the highest one, and the map
            above it never changes its size: that made it flicker with every pick (feedback 333). */}
        <div className="cod-morning-cards" role="status">
          {homes.map(({ name, about, near, x, y }, n) => (
            <div key={`${x} ${y}`} className="cod-morning-card" data-off={mine !== n || undefined}>
              <b>
                {n + 1}. {name}
              </b>
              <span>{about}</span>
              <span>{near}</span>
            </div>
          ))}
        </div>
        {!run && (
          <button
            type="button"
            data-off={mine === null || undefined}
            disabled={mine === null}
            onClick={() => mine !== null && begin(mine)}
          >
            Begin here
          </button>
        )}
        <p>{says}</p>
      </footer>
    </div>
  );
}
