"use client";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { standing, type View } from "./game";
import { colourOf, inkOn } from "./look";
import { dollars } from "./words";

/** Somebody, as a round piece in their colour with their letter. */
export function Token({ seat, name }: { seat: number; name: string }) {
  const colour = colourOf(seat);
  return (
    <span className="mw-token" style={{ background: colour, color: inkOn(colour) }} aria-hidden>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Who is on the wheel, with what they have on it. With many of you only a token each fits. */
export function Riders({
  view,
  names,
  seat,
}: {
  view: View;
  names: readonly string[];
  seat: number;
}) {
  const { stay, money, chairs } = view;
  if (!stay) return null;
  const lost = stay.said?.what === "red" && view.phase === "rest" ? stay.said.lost : [];
  const state = (s: number) => (stay.on[s] ? "on" : lost.includes(s) ? "lost" : "off");
  const seats = [...chairs.keys()].sort((a, b) => Number(b === seat) - Number(a === seat));
  const many = chairs.length > 5;
  return (
    <ul className="mw-riders" data-many={many || undefined}>
      {seats.map((s) => {
        const now = stay.on[s] ? dollars(stay.pots[s] ?? 0) : lost.includes(s) ? "✕" : "off";
        const name = s === seat ? "You" : (names[s] ?? "");
        const says = `${name}: ${stay.on[s] ? `${now} on the wheel` : "off"}, ${dollars(money[s] ?? 0)} safe`;
        return (
          <li
            key={s}
            data-state={state(s)}
            data-turn={(view.phase === "swing" && stay.who === s) || undefined}
            aria-label={says}
          >
            {many ? (
              <Token seat={s} name={names[s] ?? ""} />
            ) : (
              <>
                <b>{name}</b>
                <i>{now}</i>
                <small>{dollars(money[s] ?? 0)} safe</small>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Everybody with what they have, the best first. */
export function Everybody({
  money,
  gains,
  names,
  seat,
  most,
}: {
  money: readonly number[];
  gains?: readonly number[];
  names: readonly string[];
  seat: number;
  /** Only so many of them, and always you. */
  most?: number;
}) {
  const order = standing(money);
  const own = order.indexOf(seat);
  const shown =
    most === undefined || order.length <= most
      ? order
      : own < most
        ? order.slice(0, most)
        : [...order.slice(0, most - 1), seat];
  return (
    <ol className="mw-standing">
      {shown.map((s) => (
        <li key={s} data-you={s === seat || undefined}>
          <span>{order.findIndex((one) => money[one] === money[s]) + 1}</span>
          <Token seat={s} name={names[s] ?? ""} />
          <span>{s === seat ? "You" : names[s]}</span>
          <b>
            {dollars(money[s] ?? 0)}
            {gains && (gains[s] ?? 0) > 0 && <small> +{dollars(gains[s] ?? 0)}</small>}
          </b>
        </li>
      ))}
    </ol>
  );
}

/** Seconds from soft to hard. */
const UP = 1.1;
/**
 * How hard you swing it without a thumb: one tap and the bar runs, another one and the wheel goes as hard as it stood. For a
 * mouse and for the keyboard.
 */
export function Power({
  onSwing,
  disabled,
  lit = false,
}: {
  onSwing(hard: number): void;
  disabled: boolean;
  lit?: boolean;
}) {
  const [runs, setRuns] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const hard = useRef(0);
  useEffect(() => {
    if (!runs) return;
    let frame = 0;
    const since = performance.now();
    const go = (now: number) => {
      const t = ((now - since) / 1000 / UP) % 2;
      hard.current = t < 1 ? t : 2 - t;
      if (bar.current) bar.current.style.transform = `scaleX(${hard.current})`;
      frame = requestAnimationFrame(go);
    };
    frame = requestAnimationFrame(go);
    return () => cancelAnimationFrame(frame);
  }, [runs]);
  useEffect(() => {
    if (disabled) setRuns(false);
  }, [disabled]);
  const tap = useCallback(() => {
    if (!runs) return setRuns(true);
    setRuns(false);
    onSwing(hard.current);
  }, [runs, onSwing]);
  return (
    <button
      type="button"
      className={lit ? "btn mw-power mw-lit" : "btn mw-power"}
      data-key="swing"
      data-runs={runs || undefined}
      disabled={disabled}
      onClick={tap}
    >
      <i ref={bar} aria-hidden="true" />
      <span>{runs ? "Tap: now!" : "Use your thumb, or tap here"}</span>
    </button>
  );
}

/** How far you are, as a bar with words on it. */
export function Meter({ part, children }: { part: number; children: React.ReactNode }) {
  return (
    <div className="mw-meter" style={{ "--part": Math.max(0, Math.min(1, part)) } as CSSProperties}>
      <i aria-hidden="true" />
      <b>{children}</b>
    </div>
  );
}
