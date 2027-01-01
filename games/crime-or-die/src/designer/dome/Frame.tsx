/** What the three ways to play under a dome have in common on the screen: the picture, your thumb, the line below it and the buttons. */
import type { DomePlay } from "@games/tumble/dome";
import { type CSSProperties, type PointerEvent, type ReactNode, useRef } from "react";
import { chipText, clayOf } from "../cardlook";
import { Clock, dollars } from "../casinoparts";
import { Hint } from "../dice/Hint";
import { Party } from "../party";
import { gained } from "../winwords";
import { type News, newsText, placeOf } from "./news";
import type { Table } from "./useDome";
import "../cardtable.css";
import "../roulette/table.css";
import "../dice/table.css";
import "./table.css";

/** What a page has of the dome, whatever they play. */
interface Dome {
  box: React.RefObject<HTMLDivElement | null>;
  play: Pick<DomePlay<Table>, "grab" | "drag" | "release"> | null;
  hud: { shakes: boolean; lifts: boolean; holds: boolean } | null;
  seen: Table;
  still: boolean;
  failed: boolean;
}

export function Frame({
  dome,
  says,
  won,
  news,
  bar,
  onOk,
  children,
}: {
  dome: Dome;
  says: string;
  won: boolean;
  news: News | null;
  /** The buttons below it. */
  bar: ReactNode;
  onOk(news: News): void;
  /** What stands over the picture. */
  children: ReactNode;
}) {
  const { box, play, hud, seen, still, failed } = dome;
  const text = failed ? "This table needs a newer browser" : hud ? says : "One moment";
  return (
    <div className="cod-cardgame cod-bettable cod-dome" data-way={seen.way} data-stage="table">
      <div className="cod-table">
        <div className="cod-table-view" ref={box} />
        {/* Whatever hears a thumb stays there until it lets go. */}
        {play && hud && (hud.shakes || hud.lifts || hud.holds) && <Hand play={play} />}
        {children}
        {news && <NewsHint {...{ news, seen, box, onOk }} />}
      </div>
      <Clock left={still ? seen.left : null} of={seen.of} />
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {text}
      </p>
      <div className="cod-bettable-bar">{bar}</div>
      <Party table={seen} says={gained} />
    </div>
  );
}

/** The whole picture is the dome for your thumb: shake it, or lift it. */
function Hand({ play }: { play: NonNullable<Dome["play"]> }) {
  const holds = useRef(false);
  const place = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top } = e.currentTarget.getBoundingClientRect();
    return [e.clientX - left, e.clientY - top] as const;
  };
  const drops = (e: PointerEvent<HTMLDivElement>) => {
    if (!holds.current) return;
    holds.current = false;
    play.release(e.timeStamp);
  };
  return (
    <div
      className="cod-dice-hand"
      onPointerDown={(e) => {
        if (e.button !== 0 || !play.grab(...place(e), e.timeStamp)) return;
        holds.current = true;
        // The finger may leave the table while it lifts.
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => holds.current && play.drag(...place(e))}
      onPointerUp={drops}
      onPointerCancel={drops}
    />
  );
}

/** The one thing that is new now, beside what it is about. */
function NewsHint({
  news,
  seen,
  box,
  onOk,
}: {
  news: News;
  seen: Table;
  box: Dome["box"];
  onOk(news: News): void;
}) {
  const [wide, high] = [box.current?.clientWidth ?? 366, box.current?.clientHeight ?? 282];
  const low =
    box.current?.parentElement?.querySelector<HTMLElement>(".cod-dome-low")?.offsetHeight ?? 0;
  const where = placeOf(news);
  // While the cloth lies there the dome is small: then it points at the big button, and otherwise at the dome itself.
  const small = where === "dome" && low > 0;
  const at = {
    x: small ? wide - 44 : where === "half" ? wide / 8 : wide / 2,
    y: where === "bar" || small ? high : where === "dome" ? high * 0.42 : high - low,
  };
  const [first, rest] = newsText(news, seen);
  // The money can also just stay where it is, so nobody has to do something to go on.
  const tells = news === "move" || news === "take" || news === "guess";
  return (
    <Hint
      {...{ news, wide, at, gap: 8, below: where === "half" }}
      {...(tells && { onOk: () => onOk(news) })}
    >
      <b>{first}</b> {rest}
    </Hint>
  );
}

/** The big button. Without `does` it waits. */
export function Go({
  text,
  small,
  does,
  keys,
}: {
  text: string;
  small?: string | undefined;
  does?: (() => void) | undefined;
  keys: boolean;
}) {
  return (
    <button type="button" className="cod-casino-go" disabled={!does} onClick={does}>
      {text}
      {small && <small>{small}</small>}
      {/* Beside a long word there is no room for it. */}
      {keys && does && !small && text.length < 7 && <kbd>Space</kbd>}
    </button>
  );
}
/** Their money, out of the game. */
export function Take({ much, does }: { much: string; does?: (() => void) | undefined }) {
  return (
    <button
      type="button"
      className="cod-dice-take"
      disabled={!does}
      onClick={does}
      aria-label={`Take ${much}`}
    >
      Take
      <small>{much}</small>
    </button>
  );
}
/** The four chips of this house. `choice`: which one is chosen. Without it every tap puts one down. */
export function Purse({
  chips,
  choice,
  cash,
  keys,
  onChoose,
}: {
  chips: readonly number[];
  choice?: number;
  cash: number;
  keys: boolean;
  onChoose(n: number): void;
}) {
  return (
    <fieldset aria-label="Your chip">
      {chips.map((c, n) => (
        <button
          key={c}
          type="button"
          aria-label={dollars(c)}
          aria-pressed={choice === undefined ? undefined : n === choice}
          data-poor={cash < c || undefined}
          style={{ "--clay": clayOf(n) } as CSSProperties}
          onClick={() => onChoose(n)}
        >
          {chipText(c)}
          {keys && <kbd>{n + 1}</kbd>}
        </button>
      ))}
    </fieldset>
  );
}
/** A number in a corner of the picture, with a word above it and one below. */
export function Plate({
  side,
  name,
  text,
  small,
  mood,
}: {
  side: "left" | "right";
  name: string;
  text: string;
  small?: string | undefined;
  mood?: "good" | "bad" | undefined;
}) {
  return (
    <p className="cod-dome-plate" data-side={side} data-mood={mood}>
      <span>{name}</span>
      <b key={text}>{text}</b>
      {small && <span>{small}</span>}
    </p>
  );
}
/** Which of the keys 1 to 4 that is, from 0. Null: another one. */
export const chipKey = (code: string): number | null => {
  const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
  return number === undefined ? null : Number(number) - 1;
};
export const isGo = (code: string) => ["Space", "Enter", "NumpadEnter"].includes(code);
