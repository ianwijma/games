/**
 * The top of the screen while somebody plays, as drawn in `mockups/screen-hud-driving.webp`: cash and health on the
 * left, the minimap, the clock and the police lights on the right. The clock is a phone, and opens the phone (row 139).
 */
import { type CSSProperties, memo, type ReactNode, useEffect, useRef } from "react";
import { giverMarks, hitMarks, jobMarks } from "../draw/jobs";
import { lawMarks, shutMarks } from "../draw/law";
import { CHOP, DEN, drawMinimap, type Mark, SACK, SAIL, VAULT, WAY, windOn } from "../draw/minimap";
import type { Other } from "../draw/play";
import { raceMarks, startMark } from "../draw/races";
import type { Squares } from "../draw/squares";
import { speedOf } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import type { Guide, Waypoint } from "../play/guide";
import { ARMY, type Law, MOST_HEAT } from "../play/law";
import { carOf } from "../play/town";
import type { World } from "../play/world";
import { bankDoor } from "../shops/bank";
import { denDoor } from "../shops/den";
import { FOAM } from "../traffic/ferries";
import { clockOf, countdown } from "./clock";
import { Knows } from "./knows";
import type { Going } from "./navigate";
import { Key } from "./ownkeys";
import { APP_ICONS, News } from "./phone";

/** Metres from left to right on the minimap, on foot and in a fast car. */
const [CLOSE, WIDE] = [230, 520];
/** Pixels of the drawing. The screen makes them bigger, so it looks as coarse as the city. */
const SIZE = [132, 84] as const;
/** Milliseconds between two pictures of it. */
const EVERY = 90;
/** One for every level of heat. The last one is that of the army (feedback 228). */
const LIGHTS = Array.from({ length: MOST_HEAT }, (_, n) => n);

/** Where a friend is, for the minimap. In the metro they are somewhere below it. */
const markOf = ({ x, y, colour, state }: Other): Mark =>
  state === "down" ? { x, y, colour: [255, 84, 76], kind: "hurt" } : { x, y, colour, kind: "mate" };

/** Streets, water, friends and the way to go. It draws itself, apart from the rest of the controls. */
const Minimap = memo(function Minimap({
  world,
  squares,
  guide,
  waypoint,
  banks,
}: {
  world: World;
  squares: Squares;
  guide: Guide | null;
  waypoint: Waypoint | null;
  /** Points out the banks: those on it, and the way to the closest one. */
  banks: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    let metres = CLOSE;
    const vaults = banks ? world.banks.map(bankDoor).map(([x, y]) => ({ x, y })) : [];
    const fronts = world.dens.map((u) => denDoor(u)).map(([x, y]) => ({ x, y }));
    const { waterDoors } = world.town;
    const chops = world.dealers.all.filter((p) => p.what === "chop");
    const docks = world.dealers.all.filter((p) => p.what === "dock");
    const marinas = world.town.marinas.map(({ x, y }): Mark => {
      return { x, y, colour: SAIL, kind: "sail" };
    });
    const landings = world.landings.map(({ x, y }): Mark => {
      return { x, y, colour: FOAM, kind: "ship" };
    });
    const draw = () => {
      const { hero } = world;
      const { x, y } = world.focus();
      const car = carOf(hero);
      const { heat, circle } = world.law;
      const hunt = heat > 0 ? circle : null;
      const goal = CLOSE + (WIDE - CLOSE) * Math.min(1, (car ? 8 + speedOf(car) : 0) / 32);
      // Far enough out to see where the circle ends.
      metres += (Math.max(goal, hunt ? hunt.r * 2.5 : 0) - metres) * 0.08;
      const dir = car ? car.dir : Math.atan2(hero.dy, hero.dx);
      const marks: Mark[] = [];
      const far = (s: { x: number; y: number }) => Math.hypot(s.x - x, s.y - y);
      /** The closest one, at the edge when it is further away, and all that are on the map. */
      const point = (all: readonly { x: number; y: number }[], more: Omit<Mark, "x" | "y">) => {
        const least = all.reduce((a, s) => Math.min(a, far(s)), Infinity);
        for (const s of all) {
          if (far(s) <= Math.max(least, metres / 2)) marks.push({ x: s.x, y: s.y, ...more });
        }
      };
      const afloat = hero.swims || (car !== null && isBoat(car));
      const on = (m: Mark) => Math.abs(m.x - x) < metres / 2 && Math.abs(m.y - y) < metres / 2;
      // In a job of the group only that counts, and what they cannot do without (feedback 321).
      if (!world.job) {
        // On foot there is nothing to sell.
        if (car && afloat) point(docks, { colour: CHOP, kind: "ship" });
        else if (car) point(chops, { colour: CHOP, kind: "chop" });
        point(vaults, { colour: VAULT, kind: "bank" });
        point(world.ownCars, { colour: DEN, kind: "chop" });
        // Only when it is close: along the edge it would be in the way all day.
        marks.push(...marinas.filter(on), ...landings.filter(on));
        // Whoever has a job you run into: only the big map says where all of them are.
        marks.push(...giverMarks(world).filter(on), ...hitMarks(world).filter(on));
        marks.push(...startMark(world).filter(on));
      }
      if (world.ownBoat) marks.push({ ...world.ownBoat, colour: DEN, kind: "ship" });
      // On the water it says where they can go in from there.
      point(afloat ? waterDoors : fronts, { colour: DEN, kind: "den" });
      point(world.town.bags, { colour: SACK, kind: "bag" });
      marks.push(...lawMarks(world).filter(on), ...shutMarks(world), ...raceMarks(world));
      marks.push(...jobMarks(world));
      for (const to of [guide?.goal, waypoint?.goal]) {
        if (to) marks.push({ x: to.x, y: to.y, colour: WAY, kind: "goal" });
      }
      // Friends on top: one of them can be the goal.
      marks.push(...(world.friends as Other[]).map(markOf));
      drawMinimap(c, squares, SIZE, { x, y, dir }, metres, marks, guide?.way, hunt);
      // Only while they sail (row 482).
      if (car && isBoat(car)) windOn(c, SIZE, world.town.sea.wind);
    };
    draw();
    const timer = setInterval(draw, EVERY);
    return () => clearInterval(timer);
  }, [world, squares, guide, waypoint, banks]);
  return <canvas ref={canvas} width={SIZE[0]} height={SIZE[1]} />;
});

/** How the day stands, for a game with a quota. Without one there is only the time in the city. */
export interface DayNow {
  day: number;
  /** Seconds left. Null: it did not begin yet. */
  left: number | null;
  /** The clock stands still until the first one goes out of the safehouse. */
  waits?: boolean;
  banked: number;
  quota: number;
}
/** Seconds left from which on the clock warns. */
const LATE = 120;

/** What the team has in the bank of what it needs, and behind that what this player still has on them. */
function Quota({ cash, day: { banked, quota } }: { cash: number; day: DayNow }) {
  const part = (n: number) => `${Math.min(100, (n / Math.max(1, quota)) * 100)}%`;
  const made = banked >= quota;
  return (
    <span className="cod-quota" data-made={made || undefined}>
      <small>
        {made ? "Made" : "Bank"} <b>{banked.toLocaleString("en")}</b> / {quota.toLocaleString("en")}
      </small>
      <i>
        <i style={{ width: part(banked + cash) }} />
        <i style={{ width: part(banked) }} />
      </i>
    </span>
  );
}

const EYE =
  "M12 5c5 0 8.800 3.600 10.500 7-1.700 3.400-5.500 7-10.500 7S3.200 15.400 1.500 12C3.200 8.600 7 5 12 5zm0 2.800a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400zm0 2.200a2 2 0 1 1 0 4 2 2 0 0 1 0-4z";
/**
 * Whether the police see them (feedback 258), below their lights. Out of sight it fills up while they stay there, and when it is
 * full the police give up (feedback 259). It begins together with the circle on the map.
 */
function Sight({ law: { heat, circle, hides } }: { law: Pick<Law, "heat" | "circle" | "hides"> }) {
  if (heat === 0) return null;
  const hidden = circle !== null;
  return (
    <p
      className="cod-sight"
      data-hidden={hidden || undefined}
      style={{ "--hides": hidden ? hides : 0 } as CSSProperties}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fillRule="evenodd" d={EYE} />
        {hidden && <path className="cod-sight-shut" d="M3.500 21 20.500 3" />}
      </svg>
      <span role="status">{hidden ? "Hidden" : "They see you"}</span>
    </p>
  );
}

export function Top({
  world,
  squares,
  cash,
  loaded,
  combo,
  drops,
  day,
  law,
  hour,
  health,
  line,
  radio,
  hint,
  news,
  guide,
  waypoint,
  going,
  open,
  openMap,
  openGuide,
  keys,
}: {
  world: World;
  squares: Squares;
  cash: number;
  /** That is so much that others see it. */
  loaded: boolean;
  /** How many times as much the next thing pays, and which part of the time for it is left. Null: no combo now. */
  combo: World["combo"];
  /** They have a keyboard, and can put it down here with a key. */
  drops: boolean;
  /** Null: they roam free. */
  day: DayNow | null;
  /** How many of the police lights are on, whether they see them, and for how long they still know this car and this face. */
  law: Pick<Law, "heat" | "seen" | "known" | "looks" | "circle" | "hides">;
  hour: number;
  /** The bar with health and armour. */
  health: ReactNode;
  /** What they are in or doing, such as how fast they drive. On foot there is nothing to say. */
  line: {
    title: string;
    about: string;
    whole: number | null;
    /** How full the tank with nitro is, from 0 to 1. Null: there is none in this car. */
    nitro: number | null;
  } | null;
  /** The radio of that car, below it, and what somebody who is new is told now. */
  radio: ReactNode;
  hint: ReactNode;
  /** How many new things there are on the phone. It shakes for every one that comes in. */
  news: number;
  /** Where the phone leads them, and what there is to say about it. */
  guide: Guide | null;
  /** Their own pin on the maps. */
  waypoint: Waypoint | null;
  going: Going | null;
  /** Takes the phone out of their pocket, and that with the map or with what leads them on it. */
  open: () => void;
  openMap: () => void;
  openGuide: (app: Going["by"]) => void;
  keys: boolean;
}) {
  const { heat, seen } = law;
  const clock = clockOf(hour);
  const counts = day !== null && day.left !== null;
  const time = counts ? countdown(day.left ?? 0) : clock;
  const late = counts && (day.left ?? 0) <= LATE;
  const waits = counts && day.waits === true;
  const says = waits
    ? `Day ${day.day} did not begin yet. It lasts ${time}`
    : counts
      ? `Day ${day.day}, ${time} left`
      : `It is ${clock}`;
  const banked = day
    ? `, $${day.banked.toLocaleString("en")} of $${day.quota.toLocaleString("en")} in the bank`
    : "";
  return (
    <header className="cod-hud">
      <div className="cod-hud-own">
        <output
          className="cod-cash"
          data-quota={day !== null || undefined}
          data-long={cash >= 100_000 || undefined}
          data-shows={loaded || undefined}
          aria-label={`$${cash.toLocaleString("en")} on you${loaded ? ", and everybody sees it" : ""}${banked}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 2.5h8l-1.6 4.2c4 1.7 6.6 5.6 6.6 9.4 0 3.7-3.2 5.4-9 5.4s-9-1.7-9-5.4c0-3.8 2.6-7.7 6.6-9.4z" />
            <text x="12" y="18.2">
              $
            </text>
          </svg>
          <b>${cash.toLocaleString("en")}</b>
          {drops && <Key does="drop" title="Drop your bag" />}
          {loaded && (
            <svg className="cod-eye" viewBox="0 0 24 24" aria-hidden="true">
              <path fillRule="evenodd" d={EYE} />
            </svg>
          )}
          {day && <Quota cash={cash} day={day} />}
        </output>
        {combo && (
          <b
            className="cod-combo"
            // Another number is another badge, so it jumps again.
            key={combo.times}
            style={{ "--left": `${Math.round(combo.part * 100)}%` } as CSSProperties}
          >
            <span className="cod-hidden">Combo </span>×{combo.times}
          </b>
        )}
        {health}
        {line && (
          <p className="cod-hud-line">
            <strong>{line.title}</strong>
            <span>{line.about}</span>
            {line.whole !== null && (
              <meter min={0} max={100} value={line.whole} aria-label="How whole the car is" />
            )}
            {line.nitro !== null && (
              <i
                className="cod-nitro"
                role="img"
                aria-label={line.nitro >= 1 ? "Nitro is ready" : "Nitro is filling up"}
                data-ready={line.nitro >= 1 || undefined}
                style={{ "--full": line.nitro } as CSSProperties}
              />
            )}
          </p>
        )}
        {radio}
        {hint}
      </div>
      <div className="cod-hud-city">
        <button
          type="button"
          className="cod-minimap"
          aria-label="Map of the streets around you. Opens the big map"
          onClick={openMap}
        >
          <Minimap {...{ world, squares, guide, waypoint }} banks={day !== null} />
          {keys && <Key does="map" />}
        </button>
        <button
          type="button"
          className="cod-clock"
          // Another number is another one, so it shakes again.
          key={news}
          data-news={news > 0 || undefined}
          data-late={late || undefined}
          data-waits={waits || undefined}
          aria-label={`Phone. ${says}${news > 0 ? `. ${news} new` : ""}`}
          onClick={open}
        >
          {counts && <small>{waits ? "Paused" : `Day ${day.day}`}</small>}
          <time>{time}</time>
          {keys && <Key does="apps" />}
          <News n={news} />
        </button>
        <div
          className="cod-heat"
          data-heat={heat > 0 || undefined}
          // Slow and dim while the police do not see you.
          data-hides={(heat > 0 && !seen) || undefined}
          data-army={heat >= ARMY || undefined}
        >
          <Knows law={law} />
          {/* Only for who asked for clear lights: see hints.css. The lights say it to a screen reader already. */}
          <b className="cod-heat-number" aria-hidden="true">
            {heat}
          </b>
          <div
            className="cod-lights"
            role="img"
            aria-label={heat > 0 ? `Heat ${heat} of ${MOST_HEAT}` : "No police after you"}
          >
            {LIGHTS.map((n) => (
              <svg key={n} viewBox="0 0 24 16" aria-hidden="true" data-on={n < heat || undefined}>
                <path d="M5 12a7 7 0 0 1 14 0z" />
                <path d="M3 12h18v3H3z" />
                <path d="M10.6 11 12 7.2 13.4 11z" />
              </svg>
            ))}
          </div>
        </div>
        <Sight law={law} />
        {going && (
          <button
            type="button"
            className="cod-going"
            data-end={going.end ?? undefined}
            style={going.colour && !going.end ? { borderColor: going.colour } : undefined}
            aria-label={`${going.title}. ${going.about}. Opens the app`}
            onClick={() => openGuide(going.by)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" style={{ fill: going.colour }}>
              {APP_ICONS[going.by]}
            </svg>
            <span>
              <b>{going.title}</b>
              <small>{going.about}</small>
            </span>
          </button>
        )}
      </div>
    </header>
  );
}
