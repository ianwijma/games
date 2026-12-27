/**
 * The claw machine on the screen, seen from above as everything here. One button does it all: it pays, stops the claw on its
 * way across, and then drops it. The rules are in `casino/claw.ts`.
 */
import { type ReactNode, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ACROSS, AWAY, type ClawView, LIFTS, type Lift, LOSES, PLAY, SWEEP } from "../casino/claw";
import { type CasinoProps, dollars } from "./casinoparts";
import { PrizeArt, prizeText } from "./prizeart";

/** The box in the picture: from 0 to 1 across and away from you. */
const [LEFT, LOW, WIDE, HIGH] = [12, 84, 100, 72] as const;
const across = (x: number) => LEFT + x * WIDE;
const away = (y: number) => LOW - y * HIGH;
/** There and back over the box, so many seconds after it began. */
export function sweepAt(seconds: number): number {
  const part = (seconds / SWEEP) % 2;
  return part < 1 ? part : 2 - part;
}
/** What it does in the seconds after it went down: where it is, how low, how far open, and whether it has the thing. */
export function liftAt(t: number, x: number, y: number, holds: boolean) {
  const part = Math.min(1, Math.max(0, t / LIFTS));
  // Down, close, up, to the hole, and open.
  const low = part < 0.2 ? part / 0.2 : part < 0.3 ? 1 : part < 0.45 ? 1 - (part - 0.3) / 0.15 : 0;
  const way = Math.min(1, Math.max(0, (part - 0.45) / 0.45));
  const open = part < 0.2 ? 1 : part < 0.3 ? 1 - (part - 0.2) / 0.1 : part > 0.92 ? 1 : 0;
  const has = part >= 0.28 && (holds ? part < 0.93 : part < LOSES);
  return { x: x * (1 - way), y: y * (1 - way), low, open, has };
}
interface Plays {
  round: number;
  /** When this way began, and where they stopped it. */
  since: number;
  x: number | null;
  y: number | null;
}
/** It goes down: what lay there then, because the owner's device can be ready before the picture is. */
interface Goes {
  round: number;
  since: number;
  x: number;
  y: number;
  lift: Lift;
  toys: ClawView["toys"];
}
const seconds = () => performance.now() / 1000;
/** What the button does now. */
function stepOf(plays: Plays | null, goes: Goes | null): "pay" | "across" | "away" | "lifts" {
  if (goes) return "lifts";
  if (!plays) return "pay";
  if (plays.x === null) return "across";
  return plays.y === null ? "away" : "lifts";
}

export function Claw({ table, cash, keys, bet, handle }: CasinoProps & { table: ClawView }) {
  const { price, round, phase, lift, bags, big, got, sold = false } = table;
  const [plays, setPlays] = useState<Plays | null>(null);
  const [goes, setGoes] = useState<Goes | null>(null);
  /** They paid, and the owner's device did not say yet that it goes. */
  const [asked, setAsked] = useState(false);
  /** What came of it: nothing below it, or it slipped. */
  const [missed, setMissed] = useState<"nothing" | "slipped" | null>(null);
  const claw = useRef<SVGGElement>(null);
  const line = useRef<SVGGElement>(null);
  const held = useRef<SVGGElement>(null);

  useEffect(() => {
    if (phase !== "aim" || plays?.round === round) return;
    setPlays({ round, since: seconds(), x: null, y: null });
    setGoes(null);
    setMissed(null);
    setAsked(false);
  }, [phase, round, plays]);
  /** The last one they saw go down: the picture can be ready before the owner's device is, and then it is not a new one. */
  const seen = useRef(-1);
  useEffect(() => {
    if (phase !== "lift" || !lift || seen.current === round) return;
    const { x, y, toys } = table;
    seen.current = round;
    setGoes({ round, since: seconds(), x: x ?? 0, y: y ?? 0, lift, toys });
  }, [phase, round, lift, table]);
  useEffect(() => {
    if (!goes) return;
    const timer = setTimeout(() => {
      setMissed(goes.lift.holds ? null : goes.lift.toy < 0 ? "nothing" : "slipped");
      setGoes(null);
      setPlays(null);
    }, LIFTS * 1000);
    return () => clearTimeout(timer);
  }, [goes]);
  useEffect(() => {
    if (!asked) return;
    const timer = setTimeout(() => setAsked(false), 1500);
    return () => clearTimeout(timer);
  }, [asked]);

  /** Where the claw is now. */
  const aim = () => {
    if (!plays) return { x: 0, y: 0 };
    const now = sweepAt(seconds() - plays.since);
    return plays.x === null ? { x: now, y: 0 } : { x: plays.x, y: plays.y ?? now };
  };
  const at = useRef(aim);
  at.current = aim;
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const now = goes
        ? liftAt(seconds() - goes.since, goes.x, goes.y, goes.lift.holds)
        : { ...at.current(), low: 0, open: 1, has: false };
      const [x, y] = [across(now.x), away(now.y)];
      // From above: what goes down gets smaller.
      const size = (1 - now.low * 0.28) * (big ? 1.5 : 1);
      claw.current?.setAttribute("transform", `translate(${x} ${y}) scale(${size})`);
      claw.current?.style.setProperty("--open", String(now.open));
      line.current?.setAttribute("transform", `translate(0 ${y})`);
      const toy = held.current;
      if (toy) {
        toy.style.display = now.has ? "" : "none";
        toy.setAttribute("transform", `translate(${x} ${y}) scale(${1.15 - now.low * 0.15})`);
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [goes, big]);

  const poor = cash < price;
  const empty = table.toys.length === 0 && !goes;
  const step = stepOf(plays, goes);
  const off = step === "lifts" || (step === "pay" && (poor || empty || asked || phase !== "idle"));
  const press = () => {
    if (off) return;
    if (step === "pay") {
      setAsked(true);
      setMissed(null);
      bet(PLAY, price);
    } else if (plays) {
      const now = aim();
      const spot = Math.round((step === "across" ? now.x : now.y) * 100);
      bet((step === "across" ? ACROSS : AWAY) + spot, 0);
      const own = step === "across" ? { x: spot / 100, since: seconds() } : { y: spot / 100 };
      setPlays({ ...plays, ...own });
    }
  };
  useImperativeHandle(handle, () => (code: string) => {
    if (code !== "Space" && code !== "Enter" && code !== "NumpadEnter") return false;
    press();
    return true;
  });

  const fresh = step === "pay" && !asked && phase === "idle";
  const says = !fresh
    ? { pay: "", across: "Stop it above what you want", away: "Now the other way", lifts: "" }[step]
    : got !== null
      ? prizeText(got, sold)
      : missed === "slipped"
        ? "It slipped! But it lies closer now"
        : missed === "nothing"
          ? "Nothing there"
          : empty
            ? "Empty. They fill it again tonight"
            : bags
              ? "Nobody knows what is in the bags"
              : "Straight above it holds best";
  const word = {
    pay: empty ? "Empty" : poor ? "Not enough cash" : `Play for ${dollars(price)}`,
    ...{ across: "Stop", away: "Drop", lifts: "Wait" },
  }[step];
  // While it goes down everything lies where it lay. What fell lies on its new spot from then on.
  const toys = goes?.toys ?? table.toys;
  const art = big ? 40 : 22;
  return (
    <div className="cod-claw">
      <svg
        className="cod-clawbox"
        viewBox="0 0 124 96"
        role="img"
        aria-label={`A box with ${toys.length} things in it`}
      >
        <path d="M1 1h122v94H1z" fill="#5a2a78" stroke="#ffc76a" strokeWidth="2" />
        <path d="M4 4h116v88H4z" fill="#2b1a40" />
        <path d="M4 26h116M4 48h116M4 70h116M33 4v88M62 4v88M91 4v88" stroke="#3a2655" />
        <path d="M4 67h29v25H4z" fill="#0c0713" stroke="#ffc76a" strokeWidth="1.500" />
        <path d="M18.500 73v11m-5-5 5 6 5-6" fill="none" stroke="#ffc76a" strokeWidth="2.500" />
        {toys
          .map((t, n) => ({ t, n }))
          .sort((p, q) => q.t[2] - p.t[2])
          .map(({ t: [prize, x, y], n }) => {
            const one = goes?.lift.toy === n ? goes : null;
            return (
              <Toy key={`${n} ${prize} ${x} ${y}`} {...{ art, x: x / 100, y: y / 100 }} goes={one}>
                <PrizeArt prize={prize} n={n} />
              </Toy>
            );
          })}
        <g ref={line}>
          <path d="M4 0h116" stroke="#aeb6cc" strokeWidth="1.500" opacity="0.7" />
        </g>
        {plays?.x != null && !goes && (
          <path d={`M${across(plays.x)} 4v88`} stroke="#ffe08a" strokeDasharray="3 3" />
        )}
        {goes && goes.lift.toy >= 0 && (
          <g ref={held}>
            <Picture art={art}>
              <PrizeArt prize={goes.toys[goes.lift.toy]?.[0] ?? 0} n={goes.lift.toy} />
            </Picture>
          </g>
        )}
        <g ref={claw} className="cod-clawhand">
          <circle r="13" fill="none" stroke="#ffe08a" strokeWidth="1" strokeDasharray="2 3" />
          {[0, 120, 240].map((turn) => (
            <g key={turn} transform={`rotate(${turn})`}>
              <path className="cod-finger" d="M0-3v-8l-2-3" />
            </g>
          ))}
          <circle r="4" fill="#d9deec" stroke="#59607c" strokeWidth="1.500" />
        </g>
      </svg>
      <p className="cod-casino-says" role="status" data-won={(fresh && got !== null) || undefined}>
        {says}
      </p>
      <button type="button" className="cod-casino-go" disabled={off} onClick={press}>
        {word}
        {keys && !off && <kbd>Space</kbd>}
      </button>
    </div>
  );
}
const Picture = ({ art, children }: { art: number; children: ReactNode }) => (
  <svg x={-art / 2} y={-art / 2} width={art} height={art} viewBox="0 0 48 48" aria-hidden="true">
    {children}
  </svg>
);
interface Lies {
  art: number;
  x: number;
  y: number;
  /** The claw is after this one. */
  goes: Goes | null;
  children: ReactNode;
}
/** One thing in the box. */
function Toy(t: Lies) {
  const { art, goes, children } = t;
  const [state, setState] = useState<"lies" | "gone" | "fell">("lies");
  useEffect(() => {
    if (!goes) return;
    const { lift } = goes;
    const timers = [setTimeout(() => setState("gone"), LIFTS * 280)];
    if (!lift.holds) timers.push(setTimeout(() => setState("fell"), LIFTS * LOSES * 1000));
    return () => timers.forEach(clearTimeout);
  }, [goes]);
  if (state === "gone") return null;
  const { x, y } = state === "fell" && goes ? goes.lift : t;
  return (
    <g transform={`translate(${across(x)} ${away(y)})`}>
      <ellipse cy={art * 0.4} rx={art * 0.42} ry={art * 0.14} fill="#0c0713" opacity="0.5" />
      <Picture art={art}>{children}</Picture>
    </g>
  );
}
