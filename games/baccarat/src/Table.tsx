"use client";
import { digit, HIDDEN, linesOf, type May, type Spot, worth } from "@games/cards/baccarat";
import { CardBack, useFeedbackSource } from "@games/react";
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import "./baccarat.css";
import { Crew, Road } from "./Crew";
import type { Side, View } from "./game";
import { type Good, goodFor, placesFor } from "./help";
import { infoFor, type Key, keysFor, useChip } from "./Keys";
import { BANK_AT, BOX, boxAt, CELL, cellAt, layOf, lineAt, nameAt, totalAt } from "./lay";
import type { Play } from "./play";
import { facesOf, scoreOf, squareOf } from "./state";
import type { TableNow } from "./useTable";
import { dollars, lineOf, SIDE_NAMES, toldOf } from "./words";

/** A finger that stays on a box puts down more and more chips: after so long, and then so often. */
const [HOLDS, MORE] = [380, 95] as const;

/** Something that somebody can do at the table. */
export type Tap =
  | `cell ${number}`
  | `box ${number}`
  | `stake ${number}`
  | `dare ${"none" | "small" | "half"}`
  | `shout ${"on" | "take"}`
  | ("card" | "stay" | "on" | "takes" | "banco")
  | ("take" | "more" | "back" | "deal" | "next" | "open" | "bend");
/** A lesson that goes along: it says what they may do now. */
export interface Guide {
  /** What lights up. Null: nothing to tap. */
  lit: Tap | null;
  /** They tap this. False: that is not it now. */
  lets(tap: Tap): boolean;
  /** Some cells are the ones that the words are about. */
  cells?: readonly number[];
}

/** A computer player is done before this (ms). */
const SOON = 4000;
/** Seconds until this moment, or null. `yours`: they wait for you. Else you only see it when somebody can take long. */
function useCountdown(
  deadline: number | null,
  yours: boolean,
  serverNow: () => number,
): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null || (!yours && deadline - serverNow() < SOON)) return setLeft(null);
    const look = () => setLeft(Math.max(0, Math.ceil((deadline - serverNow()) / 1000)));
    look();
    const timer = setInterval(look, 250);
    return () => clearInterval(timer);
  }, [deadline, yours, serverNow]);
  return deadline === null ? null : left;
}

/** The whole table: the picture, everybody around it, and all that you can do. */
export function Table({
  table,
  own,
  names,
  letters,
  serverNow,
  corner,
  help,
  guide,
  children,
}: {
  table: TableNow;
  /** Your seat, or -1: you only watch. */
  own: number;
  names: readonly string[];
  letters: readonly string[];
  serverNow(): number;
  /** The button in the corner. */
  corner: ReactNode;
  /** Chances and good places. */
  help: boolean;
  guide?: Guide;
  children?: ReactNode;
}) {
  const { root, box, hand, back, play, failed, hud, bet, does, seen, behind } = table;
  const { config, phase } = seen;
  const { mode } = config;
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    // Not a card that nobody has seen.
    state: () => ({
      ...{ mode, phase, round: seen.round, players: seen.chairs.length },
      ...{ money: own < 0 ? 0 : scoreOf(seen, own), lesson: guide !== undefined },
    }),
  });

  const [chip, nextChip] = useChip(bet.unit);
  /** Where you want this card, before the table has heard of it. */
  const [want, setWant] = useState<{ step: number; cell: number } | null>(null);
  const said = seen.nines.places[own] ?? null;
  const chosen = want?.step === seen.step ? want.cell : said;

  const lets = (tap: Tap) => guide?.lets(tap) ?? true;
  const lit = (tap: Tap) => guide?.lit === tap || undefined;
  const may = hud?.may ?? null;
  const good = help ? goodFor(seen, own) : null;
  // A choice waits until everything that it is about lies there.
  const waits = hud !== null && hud.moving && phase !== "bend" && phase !== "lay";
  const keys = waits ? [] : keysFor(seen, own, { bet, does, help });
  // A lesson says it in its own words, and needs the room.
  const told = waits || (guide && phase === "hold") ? null : toldOf(seen, own, names);
  const yours = own >= 0 && isYours(seen, own);
  const left = useCountdown(guide ? null : seen.deadline, yours, serverNow);
  const line = lineOf(seen, own, names);

  const lay = (cell: number) => {
    play?.sound.tap();
    // It is on its way there already, or all of them have chosen.
    if (behind || (want?.step === seen.step && want.cell === cell)) return;
    if (!lets(`cell ${cell}`)) return;
    setWant({ step: seen.step, cell });
    void does({ type: "lay", step: seen.step, cell }).then((good) => good || setWant(null));
  };
  /** The button that the table has not heard of yet. Until then another tap is only impatience. */
  const [sent, setSent] = useState<Tap | null>(null);
  const press = ({ tap, act }: Key) => {
    play?.sound.tap();
    // A price can change under a finger, and then the table says so. Everything else is simply over.
    const over = behind && tap !== "take" && tap !== "more";
    if (sent !== null || over || !lets(tap)) return;
    setSent(tap);
    void act().then(() => setSent(null));
  };
  const put = (side: Side): boolean => {
    play?.sound.tap();
    return sent === null && !behind && lets(`box ${side}`) && bet.put(side, chip);
  };

  return (
    <div className="bc" ref={root} data-mode={mode} data-phase={phase}>
      <div className="bc-table" ref={box} />
      {play && hud && (
        <Marks {...{ play, view: seen, own, sized: hud.sized, told: told !== null }} />
      )}
      {play && hud && mode === "nines" && phase === "lay" && own >= 0 && (
        <Cells
          {...{ play, view: seen, own, chosen, lit, onLay: lay }}
          good={help ? placesFor(seen, own, may) : new Map()}
          sure={may !== null && may.length < 11}
        />
      )}
      {play && hud && bet.open && <Boxes {...{ play, view: seen, own, lit, onPut: put }} />}
      <div className="bc-hand" ref={hand} />
      {/* In a lesson the card waits until it is its turn. */}
      {play && hud?.yours && (!guide || lit("bend") || lit("open")) && (
        <Hand play={play} sized={hud.sized} />
      )}
      <header className="bc-top">
        <div className="bc-head">
          {corner}
          <div className="bc-plate" data-mind={(yours && phase !== "told") || undefined}>
            <b>
              {own < 0 ? "Baccarat" : dollars(scoreOf(seen, own) - (bet.open ? bet.much : 0))}
              {left !== null && (
                <time data-late={(yours && left <= 5) || undefined}>{`${left} s`}</time>
              )}
            </b>
            <span role="status">{line}</span>
          </div>
          {/* Here is the button of the chat. */}
          <span className="bc-round" aria-hidden="true" />
        </div>
        <Crew view={seen} names={names} letters={letters} own={own} />
        {mode === "squeeze" && <Road road={seen.squeeze.road} />}
      </header>
      {told && play && (
        <div
          className="bc-told"
          data-mood={told.mood}
          key={`${seen.round}.${seen.step}`}
          // A bank that goes on is still full of chips, so then it stands under them.
          style={{ top: play.card.top + play.card.height * (phase === "hold" ? 0.89 : 0.42) }}
        >
          <b>{told.big}</b>
          <span role="status">{told.small}</span>
        </div>
      )}

      <div className="bc-bar" hidden={own < 0 || phase === "over"}>
        <p className="bc-info">{told ? null : infoFor(seen, own, help, chosen !== null)}</p>
        <Tiles may={may} good={good} />
        <div className="bc-keys" data-many={keys.length > 3 || undefined}>
          {bet.open && (
            <button
              type="button"
              className="bc-chip"
              aria-label={`Every tap is ${dollars(chip)}. Tap for another chip`}
              disabled={bet.ready || guide !== undefined}
              onClick={() => {
                play?.sound.tap();
                nextChip();
              }}
            >
              <b>{`$${chip}`}</b>
            </button>
          )}
          {keys.map((key) => (
            <button
              key={key.tap}
              type="button"
              className={key.primary ? "btn primary" : "btn"}
              data-key={key.tap}
              data-lit={lit(key.tap)}
              data-sent={sent === key.tap || undefined}
              disabled={key.off}
              aria-pressed={key.pressed}
              onClick={() => press(key)}
            >
              {key.text}
              {key.small && <small>{key.small}</small>}
            </button>
          ))}
        </div>
      </div>
      {children}
      {/* The back of the cards, for the painter. */}
      <div ref={back} hidden aria-hidden="true">
        <CardBack width={504} height={704} />
      </div>
      {failed && (
        <div className="paper slip bc-over" role="alert">
          <h2>The table did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

/** The table waits for you. */
function isYours(view: View, own: number): boolean {
  const { phase, bank, bend, ready } = view;
  if (phase === "bend") return bend?.turner === own;
  if (phase === "stake" || phase === "hold") return bank.holder === own;
  if (phase === "look") {
    return (bank.leader === own && !bank.looked[0]) || (bank.holder === own && !bank.looked[1]);
  }
  if (phase === "choose") return (bank.asks === 1 ? bank.holder : bank.leader) === own;
  return ready[own] === false;
}

const at = (play: Play, spot: Spot): CSSProperties => {
  const { x, y } = play.where(spot);
  return { left: x, top: y };
};

/** What stands on the cloth beside the cards and the chips: names, numbers and amounts. */
function Marks({
  play,
  view,
  own,
  told,
}: {
  play: Play;
  view: View;
  own: number;
  /** Everything is in another place when this changes. */
  sized: number;
  told: boolean;
}) {
  const { config, nines, squeeze, bank, phase } = view;
  if (config.mode === "nines") {
    const lines = linesOf(squareOf(nines.squares[Math.max(0, own)] ?? []));
    const open = nines.bank.slice(0, nines.opened);
    const total = digit(facesOf(open));
    return (
      <div className="bc-marks">
        {lines.map(({ cards, total: has }, k) => {
          if (cards === 0) return null;
          const won = told ? has > total : undefined;
          return (
            <b
              // biome-ignore lint/suspicious/noArrayIndexKey: a line is its number
              key={k}
              className="bc-line"
              data-full={cards === 3 || undefined}
              data-won={won}
              style={at(play, lineAt(k))}
            >
              <span className="sr-only">{`${k < 3 ? "Row" : "Column"} ${(k % 3) + 1}: `}</span>
              {has}
              {won !== undefined && <span className="sr-only">{won ? ", won" : ", lost"}</span>}
            </b>
          );
        })}
        {open.length > 0 && (
          <b className="bc-total" style={at(play, BANK_AT)}>
            {total}
          </b>
        )}
      </div>
    );
  }
  const isBank = config.mode === "bank";
  const hands = isBank ? bank.hands : squeeze.hands;
  const mine = (side: Side) =>
    isBank
      ? side === 1
        ? bank.holder === own
        : (bank.bets[own] ?? 0) > 0
      : squeeze.bets[own]?.side === side;
  const shown = hands[0].length > 0;
  const { piles } = layOf(view, own, new Set()).scene;
  return (
    <div className="bc-marks">
      {shown &&
        ([0, 1] as const).map((side) => (
          <i key={side} className="bc-name" style={at(play, nameAt(side))}>
            {isBank && side === 0 ? "Against" : SIDE_NAMES[side]}
          </i>
        ))}
      {([0, 1] as const).map((side) => {
        const faces = facesOf(hands[side]);
        const known = faces.filter((card) => card !== HIDDEN);
        // Of a hand in the dark one open card says nothing about all of it. And this page knows your own two before you
        // have bent them: then the number would tell what comes.
        const bends = phase === "look" && !bank.looked[side];
        const dark = isBank && (bends || faces.slice(0, 2).includes(HIDDEN));
        if (known.length === 0 || dark) return null;
        return (
          <b
            key={side}
            className="bc-total"
            data-yours={mine(side) || undefined}
            style={at(play, totalAt(side))}
          >
            <span className="sr-only">{`${SIDE_NAMES[side]} has `}</span>
            {digit(known)}
          </b>
        );
      })}
      {phase !== "told" &&
        piles.map(({ id, much, at: spot }) => (
          <i
            key={id}
            className="bc-much"
            data-yours={id.startsWith("mine") || undefined}
            style={at(play, { ...spot, z: spot.z + 3 })}
          >
            {dollars(much)}
          </i>
        ))}
    </div>
  );
}

/** Real buttons over the places of your square, so a finger, a keyboard and a screen reader can all use them. */
function Cells({
  play,
  view,
  own,
  chosen,
  good,
  sure,
  lit,
  onLay,
}: {
  play: Play;
  view: View;
  own: number;
  chosen: number | null;
  /** How good each place is, from 0 to 1. */
  good: ReadonlyMap<number, number>;
  /** Something is known of the card. */
  sure: boolean;
  lit(tap: Tap): true | undefined;
  onLay(cell: number): void;
}) {
  return (
    <fieldset className="bc-cells" aria-label="Your square">
      {(view.nines.squares[own] ?? []).map((card, cell) => {
        if (card) return null;
        const { x, z } = cellAt(cell);
        const from = play.where({ x: x - CELL.wide, z: z - CELL.deep });
        const to = play.where({ x: x + CELL.wide, z: z + CELL.deep });
        const shine = sure ? (good.get(cell) ?? 0) : 0;
        return (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a place is its number
            key={cell}
            type="button"
            aria-label={`Row ${Math.floor(cell / 3) + 1}, column ${(cell % 3) + 1}${shine > 0.98 ? ", the best place" : ""}`}
            aria-pressed={chosen === cell}
            data-lit={lit(`cell ${cell}`)}
            style={
              {
                ...{ left: from.x, top: from.y, width: to.x - from.x, height: to.y - from.y },
                "--good": shine.toFixed(2),
              } as CSSProperties
            }
            onClick={() => onLay(cell)}
          />
        );
      })}
    </fieldset>
  );
}

/** Player and Bank, as two big buttons on the cloth. */
function Boxes({
  play,
  view,
  own,
  lit,
  onPut,
}: {
  play: Play;
  view: View;
  own: number;
  lit(tap: Tap): true | undefined;
  onPut(side: Side): boolean;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  const put = useRef(onPut);
  put.current = onPut;
  const press = (side: Side) => {
    stop();
    const more = () => {
      if (put.current(side)) timer.current = setTimeout(more, MORE);
    };
    if (put.current(side)) timer.current = setTimeout(more, HOLDS);
  };
  return (
    <fieldset className="bc-boxes" aria-label="Where your money goes" onPointerLeave={stop}>
      {([0, 1] as const).map((side) => {
        const { x, z } = boxAt(side);
        const from = play.where({ x: x - BOX.wide / 2, z: z - BOX.deep / 2 });
        const to = play.where({ x: x + BOX.wide / 2, z: z + BOX.deep / 2 });
        const mine = view.squeeze.bets[own];
        const much = mine?.side === side ? `, ${dollars(mine.much)} of yours` : "";
        return (
          <button
            key={side}
            type="button"
            aria-label={`${SIDE_NAMES[side]}, pays 1 to 1${much}`}
            data-lit={lit(`box ${side}`)}
            style={{ left: from.x, top: from.y, width: to.x - from.x, height: to.y - from.y }}
            onPointerDown={() => press(side)}
            onPointerUp={stop}
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()}
            // From a keyboard. A finger was heard already.
            onClick={(e) => e.detail === 0 && put.current(side)}
          />
        );
      })}
    </fieldset>
  );
}

/** So far around the card, in pixels, a finger still holds it. */
const AROUND = 34;
/** The card in your hand: pull an edge, or tap. */
function Hand({ play }: { play: Play; sized: number }) {
  const holds = useRef(false);
  const place = (e: PointerEvent<HTMLButtonElement>) => {
    const from = e.currentTarget.offsetParent?.getBoundingClientRect();
    return [e.clientX - (from?.left ?? 0), e.clientY - (from?.top ?? 0)] as const;
  };
  const { left, top, width, height } = play.card;
  const lets = () => {
    if (!holds.current) return;
    holds.current = false;
    play.release();
  };
  return (
    <button
      type="button"
      className="bc-card"
      aria-label="The card in your hand. Pull an edge to look, or tap: the short edge, the long edge, open"
      style={{
        ...{ left: left - AROUND, top: top - AROUND },
        ...{ width: width + AROUND * 2, height: height + AROUND * 2 },
      }}
      onPointerDown={(e) => {
        play.sound.tap();
        if (!play.press(...place(e))) return;
        holds.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => holds.current && play.move(...place(e))}
      onPointerUp={lets}
      onPointerCancel={lets}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail !== 0) return;
        play.sound.tap();
        play.tap();
      }}
    />
  );
}

const NAMES = ["A", "2", "3", "4", "5", "6", "7", "8", "9"];
/** What the card in the hand can still be, and how good that is: a bar. Tens and pictures are all nothing, so they are one. */
function Tiles({ may, good }: { may: May | null; good: Good | null }) {
  const can = (w: number) => may?.some((kind) => worth(kind) === w) === true;
  return (
    <ul
      className="bc-tiles"
      data-off={may === null || undefined}
      aria-label="What this card can be"
    >
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((w) => {
        const chances = can(w) ? good?.(w) : undefined;
        const [win, tie] = [chances?.win ?? 0, chances?.tie ?? 0];
        const style = {
          "--win": `${(win * 100).toFixed(0)}%`,
          "--tie": `${((win + tie) * 100).toFixed(0)}%`,
        } as CSSProperties;
        return (
          <li
            key={w}
            data-no={!can(w) || undefined}
            data-good={win >= 0.5 || undefined}
            aria-hidden={!can(w)}
            style={style}
          >
            {w === 0 ? (
              <>
                10 J
                <br />Q K
              </>
            ) : (
              NAMES[w - 1]
            )}
          </li>
        );
      })}
    </ul>
  );
}
