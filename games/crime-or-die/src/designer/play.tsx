/** Walking and driving through the map yourself: the thumb stick, the keys, the buttons and what you see. */
import { useEffect, useRef, useState } from "react";
import type { CityView } from "../draw/index";
import { STEP, speedOf } from "../drive/car";
import type { Wish } from "../play/world";
import { type Goods, SHOP_KINDS } from "../shops/kinds";

const KEYS: Record<string, "up" | "down" | "left" | "right" | "hand" | "run"> = {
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
/** Pixels: nothing happens below the first, and the second is as far as it goes. */
const [DEAD, FULL] = [8, 62];

interface Seen {
  car: string | null;
  speed: number;
  near: string | null;
  trailer: boolean;
  damage: number;
  score: number;
  swims: boolean;
  /** The shop they are in, and what they can buy when they stand at the till. */
  shop: { name: string; slogan: string } | null;
  goods: readonly Goods[];
  bag: number;
}

export function Play({ view, onStop }: { view: CityView; onStop: () => void }) {
  const [seen, setSeen] = useState<Seen | null>(null);
  const stick = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLElement>(null);
  const touch = useRef<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null);
  const held = useRef(new Set<string>());
  const hand = useRef(false);
  const ease = useRef(0);

  useEffect(() => {
    const world = view.startPlay();
    if (!world) return;
    const { current: keys } = held;
    view.wish = (): Wish => {
      const t = touch.current;
      const goal = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
      // Keys are all or nothing, so the wheel turns there in a moment instead of at once.
      const most = STEP / (goal === 0 ? 0.08 : 0.12);
      ease.current += Math.max(-most, Math.min(most, goal - ease.current));
      const push = t ? Math.min(1, Math.max(0, Math.hypot(t.dx, t.dy) - DEAD) / FULL) : 0;
      return {
        toward: t ? Math.atan2(t.dy, t.dx) : 0,
        push,
        gas: keys.has("up") ? 1 : 0,
        brake: keys.has("down") ? 1 : 0,
        turn: world.hero.car ? ease.current : goal,
        hand: hand.current || keys.has("hand"),
        run: hand.current || keys.has("run"),
      };
    };
    const timer = setInterval(() => {
      const { car, swims } = world.hero;
      setSeen({
        car: car?.vehicle.label ?? null,
        speed: car ? Math.round(speedOf(car) * 3.6) : 0,
        near: world.within()?.label ?? null,
        trailer: Boolean(car?.trailer) && car !== null && speedOf(car) < 2,
        damage: car?.damage ?? 0,
        score: world.score,
        swims,
        shop: world.inside?.unit.kind ?? null,
        goods: world.offer()?.goods ?? [],
        bag: world.bag.length,
      });
    }, 120);
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.code];
      if (k) keys.add(k);
      else if ((e.code === "KeyE" || e.code === "Enter") && !e.repeat) world.use();
      else if (e.code === "KeyQ" && !e.repeat) world.drop();
      else if (e.code === "Escape") onStop();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      if (k) keys.delete(k);
    };
    const away = () => {
      keys.clear();
      touch.current = null;
      hand.current = false;
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", away);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", away);
      view.stopPlay();
    };
  }, [view, onStop]);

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
  const end = (id: number) => {
    if (touch.current?.id !== id) return;
    touch.current = null;
    show();
  };
  const world = view.play;
  const inCar = seen?.car !== null && seen !== null;
  return (
    <section className="cod-play" aria-label="Walk and drive around" ref={whole}>
      <div
        className="cod-play-pad"
        onPointerDown={(e) => {
          if (touch.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
          show();
        }}
        onPointerMove={(e) => {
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
          <strong>
            {inCar
              ? `${seen.speed} km/h`
              : (seen?.shop?.name ?? (seen?.swims ? "Swimming" : "On foot"))}
          </strong>
          <span>{seen?.car ?? seen?.shop?.slogan ?? "Drag to walk, further to run"}</span>
        </p>
        {inCar && seen.damage > 5 && (
          <meter min={0} max={100} value={100 - seen.damage} aria-label="How whole the car is" />
        )}
        <output>${(seen?.score ?? 0).toLocaleString("en")}</output>
        {!inCar && (
          <select
            aria-label="Go to a shop"
            value=""
            onChange={(e) => {
              world?.visit(e.target.value);
              e.target.blur();
            }}
          >
            <option value="">Shops</option>
            {SHOP_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" onClick={onStop}>
          Stop
        </button>
      </header>
      {seen && seen.goods.length > 0 && (
        <ul className="cod-play-goods" aria-label="For sale">
          {seen.goods.map((g, i) => (
            <li key={g.name}>
              <button type="button" disabled={g.price > seen.score} onClick={() => world?.buy(i)}>
                <span>{g.name}</span> <b>${g.price}</b>
              </button>
            </li>
          ))}
        </ul>
      )}
      <footer>
        {seen?.trailer && (
          <button type="button" onClick={() => world?.drop()}>
            Drop trailer
          </button>
        )}
        {(inCar || seen?.near) && (
          <button type="button" onClick={() => world?.use()}>
            {inCar ? "Get out" : `Steal ${seen?.near}`}
          </button>
        )}
        <button
          type="button"
          className="cod-play-main"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            hand.current = true;
          }}
          onPointerUp={() => {
            hand.current = false;
          }}
          onPointerCancel={() => {
            hand.current = false;
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {inCar ? "Hand­brake" : "Run"}
        </button>
      </footer>
    </section>
  );
}
