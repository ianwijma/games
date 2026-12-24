/** Walking and driving through the map yourself: the thumb stick, the keys, the buttons and what you see. */
import { type MouseEvent, memo, type PointerEvent, useEffect, useRef, useState } from "react";
import type { CityView } from "../draw/index";
import { STEP, speedOf } from "../drive/car";
import type { System } from "../map/index";
import { armOf, type Gear } from "../play/arms";
import type { Dealer } from "../play/dealers";
import { type Sign, Signpost } from "../play/signpost";
import type { Find } from "../play/supplies";
import { carOf } from "../play/town";
import type { Choice, Departure } from "../play/travel";
import type { Wish, World } from "../play/world";
import { VENDORS } from "../shops/carts";
import { type Goods, SHOP_KINDS } from "../shops/kinds";
import { HitButton, type Strike } from "./hit";
import { Down, HealthBar, Hurt, type Vitals, vitalsOf } from "./vitals";
import { Ammo, WeaponWheel } from "./wheel";

const KEYS: Record<string, "up" | "down" | "left" | "right" | "hand" | "run" | "special"> = {
  KeyF: "special",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  Space: "hand",
  ShiftLeft: "run",
  ShiftRight: "run",
};
/** The keys to get in, get out, get on, and help somebody up. */
const USE = new Set(["KeyE", "Enter"]);
/** Milliseconds they go on looking at the mouse after a blow. */
const LOOKS = 500;
/** Pixels: nothing happens below the first, and the second is as far as it goes. */
const [DEAD, FULL] = [8, 62];

interface Seen {
  /** The car they sit in, whether somebody else drives it, and whether the wheel is free. */
  car: string | null;
  along: boolean;
  wheel: boolean;
  speed: number;
  /** What they can get into, and whether somebody they know drives it. */
  near: string | null;
  friend: boolean;
  /** A crane they can climb into, and whether they sit in one now. */
  crane: string | null;
  working: boolean;
  /** What their vehicle can do besides driving. */
  special: string | null;
  trailer: boolean;
  damage: number;
  score: number;
  swims: boolean;
  /** The shop they are in, and what they can buy when they stand at the till. */
  shop: { name: string; slogan: string } | null;
  /** The place or area they came into last. */
  sign: Sign | null;
  /** A fence is right before them that they can climb. */
  fence: boolean;
  goods: readonly Goods[];
  bag: number;
  /** The sign of the stop they stand at, and what they can do there. */
  board: { name: string; list: Departure[] } | null;
  choices: Choice[];
  /** What the buyer pays on whose mat they stand, or why nothing. */
  sale: { label: string; open: boolean } | null;
  /** The tram or train they are in, and where it stops next. */
  ride: { title: string; next: string; stops: { name: string; seconds: number }[] } | null;
  station: boolean;
  vitals: Vitals;
  /** What is in their hands, everything they have, and whether there is anything to hit here. */
  armed: number;
  gear: Gear;
  idle: boolean;
  /** Bullets left in it, or null when it needs none, and how often it only clicked. */
  left: number | null;
  clicks: number;
  /** What they picked up last. */
  found: World["found"];
}
/** What it says when they pick something up. */
const FOUND: Record<Find, string> = {
  ...{ cash: "Cash", crate: "Crate of cash", health: "First aid", armour: "Armour" },
  ...{ bullets: "Bullets", pistol: "Pistol", smg: "SMG", shotgun: "Shotgun" },
  ...{ molotov: "Molotovs", rocket: "Rockets", flamer: "Flamethrower" },
};

/** Who buys stolen things in the harbour. */
const BUYERS: [Dealer, string][] = [
  ["export", "Export crane, for cars"],
  ["press", "Car press, for wrecks"],
  ["loads", "Shed for lorries and machines"],
];
/** The stops you can go to at once, to try them. */
const STOPS: [System, string][] = [
  ["bus", "Bus"],
  ["tram", "Tram"],
  ["metro", "Metro"],
  ["express", "Elevated train"],
];

/** "now", "40 s", "3 min". */
const waitText = (seconds: number) =>
  seconds < 1
    ? "now"
    : seconds < 60
      ? `${Math.ceil(seconds)} s`
      : `${Math.round(seconds / 60)} min`;

/** What it says at the top: what they are doing, and something about it. */
function headOf(s: Seen | null, fingers: boolean): [title: string, hint: string] {
  const walk = fingers ? "Drag to walk, further to run" : "WASD to walk, Shift runs, click hits";
  if (!s) return ["On foot", walk];
  if (s.vitals.condition !== "up") return ["On the ground", ""];
  if (s.car !== null) {
    return [`${s.speed} km/h`, s.along ? `Riding along in the ${s.car}` : s.car];
  }
  if (s.ride) return [s.ride.title, s.ride.next];
  if (s.shop) return [s.shop.name, s.shop.slogan];
  if (s.working) {
    const how = fingers ? "Drag to move the hook" : "WASD moves the hook, hold Space to lower it";
    return ["In the crane", how];
  }
  return [s.station ? "Station" : s.swims ? "Swimming" : "On foot", walk];
}

function rideOf(world: World, view: CityView): Seen["ride"] {
  const now = world.travels?.now;
  if (now?.kind !== "ride") return null;
  const stops = view.nextStops(now.id);
  return { title: now.title, next: stops[0] ? `Next: ${stops[0].name}` : "", stops };
}

/**
 * The menu to try things out. It has hundreds of choices, and the controls around it are drawn again eight
 * times a second: on a phone that was a hitch every time. So this one is drawn once.
 */
const GoTo = memo(function GoTo({ world }: { world: World }) {
  // Which hotel is the closest changes while they walk.
  const [hotels, setHotels] = useState(() => world.hotels);
  const look = () => setHotels(world.hotels);
  return (
    <select
      aria-label="Go to a shop or a stop"
      value=""
      onPointerDown={look}
      onFocus={look}
      onChange={(e) => {
        const stop = STOPS.find(([system]) => `stop-${system}` === e.target.value);
        const buyer = BUYERS.find(([what]) => `buyer-${what}` === e.target.value);
        if (stop) world.visitStop(stop[0]);
        else if (buyer) world.visitDealer(buyer[0]);
        else if (e.target.value === "airport") world.visitAirport();
        else if (e.target.value.startsWith("cart-")) world.visitCart(e.target.value);
        else if (e.target.value.startsWith("mall:")) world.visitMall(e.target.value);
        else world.visit(e.target.value);
        e.target.blur();
      }}
    >
      <option value="">Go to</option>
      <optgroup label="Closest stop">
        {STOPS.map(([system, label]) => (
          <option key={system} value={`stop-${system}`}>
            {label}
          </option>
        ))}
      </optgroup>
      <option value="airport">Closest airport</option>{" "}
      <optgroup label="Sell what you stole">
        {BUYERS.map(([what, label]) => (
          <option key={what} value={`buyer-${what}`}>
            {label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Malls">
        {world.malls.map((u) => (
          <option key={u.key} value={u.key}>
            {u.title.name} ({u.mall?.levels} floor{u.mall?.levels === 1 ? "" : "s"})
          </option>
        ))}
      </optgroup>
      <optgroup label="Closest hotel">
        {hotels.map((u) => (
          <option key={u.key} value={u.key}>
            {u.title.name} ({u.mall?.levels} floors)
          </option>
        ))}
      </optgroup>
      <optgroup label="Food carts">
        {VENDORS.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </optgroup>
      <optgroup label="Shops">
        {SHOP_KINDS.map((k) => (
          <option key={k.id} value={k.id}>
            {k.name}
          </option>
        ))}
      </optgroup>
    </select>
  );
});

export function Play({
  view,
  onStop,
  stop = "Stop",
  begin,
}: {
  view: CityView;
  onStop: () => void;
  /** What the button at the top says. */
  stop?: string;
  /** In a room somebody walks around already. Then this gives who, and it goes on when this closes. */
  begin?: () => World | null;
}) {
  const [seen, setSeen] = useState<Seen | null>(null);
  const stick = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLElement>(null);
  const touch = useRef<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null);
  const held = useRef(new Set<string>());
  const hand = useRef(false);
  /** The button for what a vehicle can do besides driving is held. */
  const special = useRef(false);
  /** The button to help somebody up is held. */
  const helps = useRef(false);
  /** Hitting, with the big button, and with the mouse: where it is, and until when they still look there. */
  const strike = useRef<Strike>({ held: false, aim: null, tapped: false });
  const mouse = useRef({ x: 0, y: 0, here: false, down: false, until: 0 });
  const ease = useRef(0);
  /** With fingers there is a stick and a big button. With keys and a mouse those are only in the way. */
  const [fingers, setFingers] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  /** Two fingers on the map: how far apart they were. */
  const pinch = useRef<{ points: Map<number, [number, number]>; far: number }>({
    points: new Map(),
    far: 0,
  });

  useEffect(() => {
    const world = begin ? begin() : view.startPlay();
    if (!world) return;
    const { current: keys } = held;
    view.wish = (): Wish => {
      const t = touch.current;
      const goal = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
      // Keys are all or nothing, so the wheel turns there in a moment instead of at once.
      const most = STEP / (goal === 0 ? 0.08 : 0.12);
      ease.current += Math.max(-most, Math.min(most, goal - ease.current));
      const push = t ? Math.min(1, Math.max(0, Math.hypot(t.dx, t.dy) - DEAD) / FULL) : 0;
      const [{ current: s }, { current: m }] = [strike, mouse];
      const fire = s.held || s.tapped || m.down;
      s.tapped = false;
      let { aim } = s;
      // With a gun they always look at the mouse, otherwise only when they hit.
      const exact =
        m.here && (m.down || Boolean(world.fight.arm.gun) || performance.now() < m.until);
      let far = Number.POSITIVE_INFINITY;
      if (exact) {
        const { x: hx, y: hy } = world.hero;
        const [[x, y], [x1]] = [view.toScreen(hx, hy), view.toScreen(hx + 1, hy)];
        aim = Math.atan2(m.y - y, m.x - x);
        // As many metres as there are pixels in one.
        far = Math.hypot(m.x - x, m.y - y) / Math.max(1, x1 - x);
      }
      return {
        fire,
        aim,
        exact,
        far,
        toward: t ? Math.atan2(t.dy, t.dx) : 0,
        push,
        gas: keys.has("up") ? 1 : 0,
        brake: keys.has("down") ? 1 : 0,
        turn: world.hero.car ? ease.current : goal,
        hand: hand.current || keys.has("hand"),
        run: hand.current || keys.has("run"),
        special: special.current || keys.has("special"),
        help: helps.current || keys.has("help"),
      };
    };
    const post = new Signpost();
    const timer = setInterval(() => {
      const { rides, swims } = world.hero;
      const car = carOf(world.hero);
      // Who gets out with the button still down does not come back with it held.
      if (!world.special()) special.current = false;
      const sale = world.sale();
      const near = world.within();
      setSeen({
        car: car?.vehicle.label ?? null,
        along: rides !== null,
        wheel: world.canTakeWheel(),
        speed: car ? Math.round(speedOf(car) * 3.6) : 0,
        near: near?.label ?? null,
        friend: near?.along ?? false,
        crane: world.crane()?.label ?? null,
        working: world.machines.run !== null,
        special: world.special(),
        trailer: !rides && Boolean(car?.trailer) && car !== null && speedOf(car) < 2,
        damage: car?.damage ?? 0,
        score: world.score,
        swims,
        shop: world.place(),
        sign: post.look(world.whereabouts(), performance.now() / 1000),
        fence: world.canClimb(),
        goods: world.offer()?.goods ?? [],
        bag: world.bag.length,
        board: world.board(),
        choices: world.choices(),
        sale: sale && { label: sale.label, open: sale.price !== null },
        ride: rideOf(world, view),
        station: world.travels?.now?.kind === "station",
        vitals: vitalsOf(world),
        armed: world.fight.armed,
        gear: world.fight.gear,
        idle: !world.fight.ready,
        left: world.fight.left,
        clicks: world.fight.clicks,
        found: world.found,
      });
    }, 120);
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.code];
      const number = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (k) {
        keys.add(k);
        if (k === "hand" && !e.repeat) world.climbOver();
      } else if (USE.has(e.code) && !e.repeat) {
        // Beside a friend who is down it helps for as long as they hold it.
        if (world.patient()) keys.add("help");
        else world.use();
      } else if (e.code === "KeyX" && !e.repeat) world.giveUp();
      else if (e.code === "KeyQ" && !e.repeat) {
        world.takeWheel() || world.drop() || world.fight.take(world.fight.last);
      } else if (e.code === "KeyR" && !e.repeat) world.sell();
      else if (number && !e.repeat) {
        // At a till they buy, anywhere else they take something in their hands.
        if (world.offer()) world.buy(Number(number) - 1);
        else world.fight.take(Number(number) - 1);
      } else if (e.key === "+" || e.key === "=") view.zoomBy(0.85);
      else if (e.key === "-") view.zoomBy(1 / 0.85);
      else if (e.code === "Escape") onStop();
      else return;
      setFingers(false);
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      if (k) keys.delete(k);
      if (USE.has(e.code)) keys.delete("help");
    };
    const away = () => {
      keys.clear();
      touch.current = null;
      for (const held of [hand, special, helps]) held.current = false;
      Object.assign(strike.current, { held: false, aim: null, tapped: false });
      mouse.current.down = false;
    };
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest("select, .cod-play-board")) return;
      e.preventDefault();
      // A mouse counts in lines in some browsers, a touchpad always in pixels.
      const pixels = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
      view.zoomBy(Math.exp(Math.max(-120, Math.min(120, pixels)) * (e.ctrlKey ? 0.008 : 0.0016)));
    };
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", away);
    return () => {
      clearInterval(timer);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", away);
      if (!begin) view.stopPlay();
    };
  }, [view, onStop, begin]);

  // Safari begins to select text or shows its magnifier when a thumb stays down, whatever the styles say.
  // Only stopping the touch itself helps, and React cannot do that. Buttons and lists keep theirs.
  const whole = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = whole.current;
    if (!el) return;
    const stop = (e: TouchEvent) => {
      const on = e.target as Element;
      const main = on.closest(".cod-play-main") !== null;
      if (e.cancelable && (main || !on.closest("button, select"))) e.preventDefault();
    };
    el.addEventListener("touchstart", stop, { passive: false });
    return () => el.removeEventListener("touchstart", stop);
  }, []);

  /** Shows the stick where the thumb went down. */
  const show = () => {
    const t = touch.current;
    const [box, dot] = [stick.current, knob.current];
    if (!box || !dot) return;
    box.hidden = t === null;
    if (!t) return;
    const area = box.parentElement?.getBoundingClientRect();
    box.style.translate = `${t.x - (area?.left ?? 0)}px ${t.y - (area?.top ?? 0)}px`;
    const far = Math.max(1, Math.hypot(t.dx, t.dy) / FULL);
    dot.style.translate = `${t.dx / far}px ${t.dy / far}px`;
  };
  /** Metres between two fingers on the map, or 0. */
  const apart = () => {
    const [p, q] = [...pinch.current.points.values()];
    return p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0;
  };
  /** The mouse is here, and its button is down or not. */
  const aimAt = (e: PointerEvent, down: boolean) => {
    const area = e.currentTarget.getBoundingClientRect();
    const { current: m } = mouse;
    // For a moment after a blow they still look that way.
    if (down || m.down) m.until = performance.now() + LOOKS;
    Object.assign(m, { x: e.clientX - area.left, y: e.clientY - area.top, here: true, down });
  };
  const end = (id: number) => {
    mouse.current.down = false;
    pinch.current.points.delete(id);
    if (touch.current?.id !== id) return;
    touch.current = null;
    show();
  };
  const world = view.play;
  const inCar = seen?.car !== null && seen !== null;
  const { vitals } = seen ?? {};
  const patient = vitals?.patient ?? null;
  const [title, hint] = headOf(seen, fingers);
  /** On their own feet, with their hands free. */
  const walks = seen !== null && !inCar && !seen.working && vitals?.condition === "up";
  /** The big button has another job than hitting. */
  const other =
    fingers &&
    !seen?.along &&
    vitals?.condition === "up" &&
    (!walks || patient !== null || seen.fence);
  /** For a button that counts as long as somebody holds it. */
  const hold = (what: { current: boolean }) => ({
    onPointerDown: (e: PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      what.current = true;
    },
    onPointerUp: () => {
      what.current = false;
    },
    onPointerCancel: () => {
      what.current = false;
    },
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  });
  return (
    <section className="cod-play" aria-label="Walk and drive around" ref={whole}>
      {vitals && <Hurt v={vitals} />}
      <div
        className="cod-play-pad"
        onPointerDown={(e) => {
          setFingers(e.pointerType !== "mouse");
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.pointerType === "mouse") {
            aimAt(e, true);
            strike.current.tapped = true;
            return;
          }
          // A finger: whatever mouse there was does not count any more.
          mouse.current.here = false;
          const { points: all } = pinch.current;
          all.set(e.pointerId, [e.clientX, e.clientY]);
          if (all.size === 2) {
            // A second finger: no more walking, but closer or further away.
            pinch.current.far = apart();
            touch.current = null;
            show();
            return;
          }
          if (touch.current) return;
          touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
          show();
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse") aimAt(e, mouse.current.down);
          const { points: all } = pinch.current;
          if (all.has(e.pointerId)) all.set(e.pointerId, [e.clientX, e.clientY]);
          const far = apart();
          if (far > 0) {
            if (pinch.current.far > 0) view.zoomBy(pinch.current.far / far);
            pinch.current.far = far;
            return;
          }
          const t = touch.current;
          if (t?.id !== e.pointerId) return;
          [t.dx, t.dy] = [e.clientX - t.x, e.clientY - t.y];
          show();
        }}
        onPointerUp={(e) => end(e.pointerId)}
        onPointerCancel={(e) => end(e.pointerId)}
      >
        <div className="cod-play-stick" ref={stick} hidden>
          <i ref={knob} />
        </div>
      </div>
      <header>
        <p>
          <strong>{title}</strong>
          <span>{hint}</span>
        </p>
        {inCar && seen.damage > 5 && (
          <meter min={0} max={100} value={100 - seen.damage} aria-label="How whole the car is" />
        )}
        <output>${(seen?.score ?? 0).toLocaleString("en")}</output>
        {!inCar && world && <GoTo world={world} />}
        <button type="button" onClick={onStop}>
          {stop}
        </button>
      </header>
      {vitals && <HealthBar v={vitals} />}
      {vitals && <Down v={vitals} keys={!fingers} giveUp={() => world?.giveUp()} />}
      {seen?.sign && (
        // Another place is another label, so it comes up again.
        <p className="cod-play-enter" key={seen.sign.key} role="status">
          <small>{seen.sign.over}</small>
          <strong>{seen.sign.name}</strong>
          <span>{seen.sign.under}</span>
        </p>
      )}
      {seen?.found && (
        <p className="cod-play-found" key={`found ${seen.found.times}`} role="status">
          + {FOUND[seen.found.what]}
        </p>
      )}
      {seen && seen.goods.length > 0 && (
        <ul className="cod-play-goods" aria-label="For sale">
          {seen.goods.map((g, i) => (
            <li key={g.name}>
              <button
                type="button"
                disabled={g.price > seen.score || g.theirs}
                onClick={() => world?.buy(i)}
              >
                <span>
                  {!fingers && <kbd>{i + 1}</kbd>} {g.name}
                </span>{" "}
                {g.does !== "floor" && <b>{g.theirs ? "Yours" : `$${g.price}`}</b>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {seen?.ride && (
        <section className="cod-play-board" aria-label="Next stops">
          <ol>
            {seen.ride.stops.map((s) => (
              <li key={s.name}>
                <span>{s.name}</span>
                <time>{waitText(s.seconds)}</time>
              </li>
            ))}
          </ol>
        </section>
      )}
      {seen?.board && (
        <section className="cod-play-board" aria-label="Departures">
          <strong>{seen.board.name}</strong>
          <ul>
            {seen.board.list.slice(0, 5).map((d) => (
              <li key={`${d.title} ${d.towards}`}>
                <b style={{ background: `rgb(${d.colour.join(" ")})` }}>{d.title}</b>
                <span>{d.towards}</span>
                <time>{waitText(d.in)}</time>
                {d.via.length > 0 && <small>{d.via.join(" · ")}</small>}
              </li>
            ))}
          </ul>
          {seen.board.list.length === 0 && <span>Nothing comes here now</span>}
        </section>
      )}
      <footer>
        {seen?.choices.map((c, i) => (
          <button key={c.label} type="button" onClick={c.act}>
            {!fingers && i === 0 && <kbd>E</kbd>} {c.label}
          </button>
        ))}
        {seen?.sale && (
          <button type="button" disabled={!seen.sale.open} onClick={() => world?.sell()}>
            {!fingers && seen.sale.open && <kbd>R</kbd>} {seen.sale.label}
          </button>
        )}
        {seen?.trailer && (
          <button type="button" onClick={() => world?.drop()}>
            {!fingers && <kbd>Q</kbd>} Drop trailer
          </button>
        )}
        {!fingers && patient && (
          <button type="button" className="cod-play-help" {...hold(helps)}>
            <i style={{ scale: `${vitals?.helped ?? 0} 1` }} />
            <kbd>E</kbd> <span>Hold to help {patient} up</span>
          </button>
        )}
        {seen?.special && (
          <button type="button" {...hold(special)}>
            {!fingers && <kbd>F</kbd>} {seen.special}
          </button>
        )}
        {!inCar && !seen?.near && (seen?.working || seen?.crane) && (
          <button type="button" onClick={() => world?.use()}>
            {!fingers && !seen.choices.length && <kbd>E</kbd>}{" "}
            {seen.working ? "Climb down" : `Work the ${seen.crane}`}
          </button>
        )}
        {seen?.wheel && (
          <button type="button" onClick={() => world?.takeWheel()}>
            {!fingers && <kbd>Q</kbd>} Take the wheel
          </button>
        )}
        {(inCar || seen?.near) && (
          <button type="button" onClick={() => world?.use()}>
            {!fingers && !seen?.choices.length && <kbd>E</kbd>}{" "}
            {inCar ? "Get out" : `${seen?.friend ? "Ride along in" : "Steal"} ${seen?.near}`}
          </button>
        )}
        {!fingers && seen?.fence && (
          <button type="button" onClick={() => world?.climbOver()}>
            <kbd>Space</kbd> Climb
          </button>
        )}
        {/* These stay together, so whatever comes up beside them never moves them from under a thumb. */}
        <div className="cod-play-thumb">
          {walks && (
            <div className="cod-play-hands">
              {(!fingers || seen.left !== null) && (
                <Ammo armed={seen.armed} left={seen.left} clicks={seen.clicks} />
              )}
              <WeaponWheel
                armed={seen.armed}
                gear={seen.gear}
                keys={!fingers}
                take={(n) => world?.fight.take(n)}
                last={() => world?.fight.take(world.fight.last)}
              />
            </div>
          )}
          {fingers && walks && !patient && !seen.fence && (
            <HitButton arm={armOf(seen.armed)} idle={seen.idle} strike={strike.current} />
          )}
          {other && (
            // Another job is another button, so a thumb that is still down does not run on.
            <button
              type="button"
              key={patient ? "help" : "main"}
              className="cod-play-main"
              data-help={patient !== null || undefined}
              {...hold(patient ? helps : hand)}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                if (patient) helps.current = true;
                // Before a fence it climbs, and does not run on as well.
                else if (!world?.climbOver()) hand.current = true;
              }}
            >
              {patient && <i style={{ scale: `1 ${vitals.helped}` }} />}
              <span>
                {patient ? "Hold to help" : inCar ? "Hand­brake" : seen?.working ? "Lower" : "Climb"}
              </span>
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
