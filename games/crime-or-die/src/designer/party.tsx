/**
 * A win that you can see: coins fly out of the game and fall over the panel, and the amount jumps out. The bigger the win, the
 * more of both. For every game in a casino and an arcade, but not for the coin pusher: that one has real coins.
 */
import { useEffect, useRef, useState } from "react";
import { type Big, bigOf, type Takings, takingsOf } from "../casino/moments";
import { TURNS } from "../casino/slots";
import type { TableView } from "../casino/table";
import { dollars } from "./casinoparts";

/** How many device pixels of the panel one of these pixels is. Big ones, as the city has. */
const PIXEL = 3;
/** By how big it is: how many coins, and seconds in which they come. */
const COINS: Readonly<Record<Big, readonly [many: number, seconds: number]>> = {
  ...{ 0: [0, 0], 1: [16, 0.25], 2: [60, 0.9], 3: [190, 2.4] },
};
/** Seconds until the last coin is out of the picture, and that the amount stays. */
const [FALLS, STAYS] = [1.6, { 0: 0, 1: 1.9, 2: 2.6, 3: 4 }] as const;
/** In these pixels, per second. */
const PULLS = 330;
/** How wide a coin is while it turns over, and its colours: edge, gold and light. */
const TURNED = [7, 5, 2, 5] as const;
const GOLD = ["#9a6a1a", "#ffcf4a", "#fff3b0"] as const;

interface Coin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds until it comes, and where it is in turning over. */
  waits: number;
  turn: number;
  bounced: boolean;
}
function coinsOf(big: Big, wide: number, high: number): Coin[] {
  const [many, seconds] = COINS[big];
  return Array.from({ length: many }, (_, n): Coin => {
    const way = Math.random() * 2 - 1;
    return {
      x: wide / 2 + way * wide * 0.12,
      y: high * 0.42,
      vx: way * wide * (big > 1 ? 0.75 : 0.5),
      vy: -high * (0.55 + Math.random() * 0.75),
      waits: (n / many) * seconds,
      turn: Math.random() * 4,
      bounced: false,
    };
  });
}
/** One picture later. False: there is nothing left to see. */
function fly(c: CanvasRenderingContext2D, coins: Coin[], dt: number): boolean {
  const { width, height } = c.canvas;
  c.clearRect(0, 0, width, height);
  let left = false;
  for (const o of coins) {
    if (o.y > height + 8) continue;
    left = true;
    o.waits -= dt;
    if (o.waits > 0) continue;
    o.vy += PULLS * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.turn += dt * 13;
    // Once on the edge of the panel, and then it is gone.
    if (!o.bounced && o.vy > 0 && o.y > height - 5) {
      [o.vy, o.bounced] = [-o.vy * 0.42, true];
    }
    const own = TURNED[Math.floor(o.turn) % TURNED.length] as number;
    const [x, y] = [Math.round(o.x - own / 2), Math.round(o.y - 4)];
    c.fillStyle = GOLD[0];
    c.fillRect(x - 1, y + 1, own + 2, 6);
    c.fillRect(x, y, own, 8);
    c.fillStyle = GOLD[1];
    c.fillRect(x, y + 1, own, 6);
    if (own < 4) continue;
    c.fillStyle = GOLD[2];
    c.fillRect(x + 1, y + 2, 1, 3);
  }
  return left;
}

/** What they just won. `n` goes up, so two of the same are two. */
interface Win {
  n: number;
  says: string;
  big: Big;
}
/** The same words as below the game: a slot machine says what fell out of it, and a table what they won on top of their bet. */
function saysOf(table: TableView, { won, bet }: Takings): string {
  if (table.game === "slots") return `+${dollars(won)}`;
  // A thing in their pocket is no money yet.
  if (table.game === "claw") {
    return table.got.some(([, sold]) => sold === false) ? "Yours!" : `+${dollars(won)}`;
  }
  if ("got" in table && table.got !== null && !table.sold) return "Yours!";
  const plays = table.game === "cabinet" || table.game === "brakes";
  return `+${dollars(plays ? won : won - bet)}`;
}
/** Looks at the table, and says so when there is something to celebrate. */
function useWin(table: TableView | null): Win | null {
  const [win, setWin] = useState<Win | null>(null);
  const was = useRef<{ game: string; own: Takings } | null>(null);
  useEffect(() => {
    const { current: old } = was;
    const own = table && takingsOf(table);
    was.current = own && { game: table.game, own };
    // Whoever sits down now does not get the party of who sat there before.
    if (!own || !old || old.game !== table.game) return;
    const fresh = own.round !== old.own.round;
    if (own.won === 0 || (!fresh && old.own.won > 0)) return;
    const big = bigOf(own);
    if (big === 0) return;
    const says = saysOf(table, own);
    const say = () => setWin((w) => ({ n: (w?.n ?? 0) + 1, says, big }));
    // The owner's device knows it when they pull, but the reels still turn.
    if (table.game !== "slots") say();
    else window.setTimeout(() => was.current?.own.round === own.round && say(), TURNS * 1000);
  }, [table]);
  return win;
}

export function Party({ table }: { table: TableView | null }) {
  const win = useWin(table);
  const [over, setOver] = useState(0);
  const picture = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!win) return;
    const timer = setTimeout(() => setOver(win.n), STAYS[win.big] * 1000);
    const canvas = picture.current;
    const c = canvas?.getContext("2d");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    if (canvas && c && !calm) {
      canvas.width = Math.ceil(canvas.clientWidth / PIXEL);
      canvas.height = Math.ceil(canvas.clientHeight / PIXEL);
      const coins = coinsOf(win.big, canvas.width, canvas.height);
      const ends = performance.now() + (COINS[win.big][1] + FALLS + 1) * 1000;
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (fly(c, coins, dt) && now < ends) frame = requestAnimationFrame(step);
        else c.clearRect(0, 0, canvas.width, canvas.height);
      };
      frame = requestAnimationFrame(step);
    }
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [win]);
  const shows = win && over < win.n ? win : null;
  // What it says in words stands below the game already, for who cannot see this.
  return (
    <div className="cod-party" data-big={shows?.big} aria-hidden="true">
      <canvas ref={picture} />
      {shows && <b key={shows.n}>{shows.says}</b>}
    </div>
  );
}
