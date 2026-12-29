/** "No Brakes" on the screen: a little road in big pixels, drawn sixty times a second. The rules are in `casino/lanes.ts`. */
import { useEffect, useRef } from "react";
import {
  AHEAD,
  COIN,
  LANES,
  newRoad,
  type Oncoming,
  type Road,
  scoreOf,
  stepRoad,
} from "../casino/lanes";
import type { Rng } from "../map/index";
import { mixer } from "../sound/mixer";

/** The picture in pixels, how wide a lane is, where the first one begins, and where the car stands. */
const [WIDE, TALL, LANE, SIDE, MINE] = [112, 128, 22, 12, 108] as const;
/** Pixels of one metre, and how big a car is. */
const [METRE, CAR_W, CAR_L] = [3.1, 12, 16] as const;
/** Metres per second at the start, and seconds of one bit of the sound of its engine. */
const [FIRST, ROARS] = [newRoad().speed, 0.13] as const;
const PAINT = ["#e0503f", "#4b83d6", "#f2c53d", "#d9deec", "#5fb56b", "#c07be0"] as const;
const across = (x: number) => SIDE + (x + 0.5) * LANE;

function car(c: CanvasRenderingContext2D, x: number, y: number, paint: string, mine = false) {
  const [l, t] = [Math.round(x - CAR_W / 2), Math.round(y - CAR_L / 2)];
  c.fillStyle = "#0c0713";
  c.fillRect(l - 1, t + 2, CAR_W + 2, 3);
  c.fillRect(l - 1, t + CAR_L - 5, CAR_W + 2, 3);
  c.fillStyle = paint;
  c.fillRect(l, t, CAR_W, CAR_L);
  c.fillStyle = "#1b2438";
  c.fillRect(l + 2, t + 4, CAR_W - 4, 3);
  c.fillRect(l + 2, t + CAR_L - 4, CAR_W - 4, 2);
  c.fillStyle = mine ? "#fff3b0" : "#ff4b43";
  c.fillRect(l + 1, mine ? t : t + CAR_L - 1, 3, 1);
  c.fillRect(l + CAR_W - 4, mine ? t : t + CAR_L - 1, 3, 1);
}
/** What it looks like now. `calm`: nothing flashes. */
export function drawRoad(c: CanvasRenderingContext2D, road: Road, calm: boolean) {
  const { far, traffic, x, over, time } = road;
  c.fillStyle = "#24543a";
  c.fillRect(0, 0, WIDE, TALL);
  // Trees and posts, so the speed can be seen.
  for (let k = -1; k < 9; k++) {
    const y = ((far * METRE + k * 18) % (18 * 9)) - 9;
    c.fillStyle = k % 2 ? "#2f6b48" : "#1b4430";
    c.fillRect(k % 2 ? 2 : 0, y, 7, 7);
    c.fillRect(WIDE - (k % 2 ? 7 : 9), y + 5, 7, 7);
  }
  c.fillStyle = "#3a3646";
  c.fillRect(SIDE - 1, 0, LANE * LANES + 2, TALL);
  c.fillStyle = "#e8e0c8";
  c.fillRect(SIDE - 1, 0, 1, TALL);
  c.fillRect(SIDE + LANE * LANES, 0, 1, TALL);
  for (let k = 1; k < LANES; k++) {
    for (let j = -1; j < 8; j++) {
      c.fillRect(SIDE + k * LANE, ((far * METRE) % 18) + j * 18, 1, 9);
    }
  }
  const at = (t: Oncoming) => MINE - t.y * METRE;
  for (const t of traffic) {
    if (t.look !== "coin") {
      car(c, across(t.lane), at(t), PAINT[Math.floor(t.look * PAINT.length)] ?? PAINT[0]);
      continue;
    }
    const [cx, cy] = [Math.round(across(t.lane)), Math.round(at(t))];
    c.fillStyle = "#9a6a1a";
    c.fillRect(cx - 4, cy - 4, 8, 9);
    c.fillStyle = "#ffcf4a";
    c.fillRect(cx - 4, cy - 4, 8, 8);
    c.fillStyle = "#fff3b0";
    c.fillRect(cx - 1, cy - 2, 2, 4);
  }
  // The police are right behind, and never catch up.
  const chase = MINE + 21 + (calm ? 0 : Math.sin(time * 5) * 2);
  car(c, across(x) + (calm ? 0 : Math.sin(time * 2.3) * 3), chase, "#f3ecf7");
  const blue = calm || Math.floor(time * 3) % 2 === 0;
  c.fillStyle = blue ? "#4b8dff" : "#ff4b43";
  c.fillRect(Math.round(across(x)) - 4, Math.round(chase) - 1, 8, 2);
  car(c, across(x), MINE, "#ff8a2b", true);
  if (!over) return;
  c.fillStyle = "#ffe08a";
  for (const [dx, dy] of [
    [-6, -14],
    [5, -12],
    [-1, -18],
    [9, -6],
    [-10, -5],
  ] as const) {
    c.fillRect(Math.round(across(x)) + dx, MINE + dy, 4, 4);
  }
}

/** One play. It tells the score a few times a second, and then that it is over. */
export function Lanes(p: {
  /** Another number is another play. */
  round: number;
  /** They play now. Otherwise the road only stands there. */
  on: boolean;
  dice: Rng;
  calm: boolean;
  road: { current: Road };
  tells: (score: number, over: boolean) => void;
}) {
  const { round, on, dice, calm, road, tells } = p;
  const picture = useRef<HTMLCanvasElement>(null);
  const now = useRef({ dice, tells });
  now.current = { dice, tells };
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new round begins a new road.
  useEffect(() => {
    const c = picture.current?.getContext("2d");
    if (!c) return;
    if (on) road.current = newRoad();
    const own = road.current;
    const { dice: rng } = now.current;
    let [frame, last, told, roars] = [0, performance.now(), 0, 0];
    const step = (at: number) => {
      // A page that was away for a moment does not jump over the traffic.
      const dt = Math.min(0.05, (at - last) / 1000);
      last = at;
      if (on) {
        const { coins } = own;
        stepRoad(own, rng, dt);
        if (own.coins > coins) mixer.play("coin", { rate: 1.1 + (own.coins % 5) * 0.06 });
        if (own.over) mixer.play("crunch");
        else if (own.time >= roars) {
          // Its engine only goes up, as the car does.
          const rate = Math.min(2.4, 0.8 + (own.speed - FIRST) * 0.05);
          mixer.play("putter", { rate });
          roars = own.time + ROARS / rate;
        }
      }
      drawRoad(c, own, calm);
      if (on && (own.over || at - told > 120)) {
        told = at;
        now.current.tells(scoreOf(own), own.over);
      }
      if (on && !own.over) frame = requestAnimationFrame(step);
    };
    step(last);
    return () => cancelAnimationFrame(frame);
  }, [round, on, calm, road]);
  return (
    <canvas
      ref={picture}
      className="cod-cabinet-screen"
      width={WIDE}
      height={TALL}
      role="img"
      aria-label={`A road with ${LANES} lanes. A metre is a point, and a coin ${COIN}. You see ${AHEAD} metres of it`}
    />
  );
}
