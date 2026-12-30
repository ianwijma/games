"use client";
import { insteadOf, type Machine, type Sign, wordsOf } from "@games/wheels/slots";
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
import { type Kind, pictureOf, useKind } from "./kind";
import { buttonOf, usePlaces } from "./places";
import type { Hud, Play } from "./play";

/** What it says, and what it points at. `below`: it lies under that, with its tip up. */
interface Pointing {
  /** Another key is another hint. */
  key?: string;
  words: ReactNode;
  at(board: HTMLElement): { x: number; y: number };
  below: boolean;
}
/** Between a hint and what it points at, in pixels. */
const APART = 12;
const EDGE = 8;

const inBoard = (board: HTMLElement, q: string) => {
  const own = board.getBoundingClientRect();
  const box = board.querySelector(q)?.getBoundingClientRect() ?? own;
  return {
    x: box.left + box.width / 2 - own.left,
    top: box.top - own.top,
    low: box.bottom - own.top,
  };
};

/** What a joker is, with the sign that it is now: words alone do not say it so well. */
function Joker({ kind, as }: { kind: Kind; as: Sign }) {
  return (
    <>
      Joker: any sign you need.
      <span className="slot-as">
        Here it is a <img src={pictureOf(kind, as)} alt={kind.machine.signs[as]?.name} />
      </span>
    </>
  );
}

function pointing(kind: Kind, play: Play, hud: Hud): Pointing | null {
  const m: Machine = kind.machine;
  const { game, advice, first, joker } = hud;
  /** A point of the machine, in the board. */
  const on = (board: HTMLElement, { x, y }: { x: number; y: number }) => {
    const [own, view] = [board, board.querySelector(".slot-view") ?? board].map((el) =>
      el.getBoundingClientRect(),
    ) as [DOMRect, DOMRect];
    return { x: x + view.left - own.left, y: y + view.top - own.top };
  };
  const lever: Pointing["at"] = (board) => {
    const { x, y } = play.lever();
    return on(board, { x, y: y + 14 });
  };
  if (joker) {
    const { x } = play.drum(joker.drum);
    const { y } = play.drum(joker.drum, -0.5);
    return {
      key: `joker ${joker.drum} ${joker.as}`,
      words: <Joker kind={kind} as={joker.as} />,
      at: (board) => on(board, { x, y: y - 6 }),
      below: true,
    };
  }
  if (first) return { words: "Pull the lever down", at: lever, below: true };
  if (!advice) return null;
  const words = wordsOf(m, game, advice);
  if (advice.do === "tick") {
    const at = (board: HTMLElement) => {
      const { x, low } = inBoard(board, `[data-square="${advice.square}"]`);
      return { x, y: low - 6 };
    };
    return { words, at, below: true };
  }
  if (advice.do === "skip") {
    const at = (board: HTMLElement) => {
      const { x, top } = inBoard(board, ".slot-go");
      return { x, y: top };
    };
    return { words, at, below: false };
  }
  if (advice.do === "nudge") {
    const { x, y } = play.drum(advice.drum, advice.way);
    const below = advice.way < 0;
    return { words, at: (board) => on(board, { x, y: y + (below ? 24 : -24) }), below };
  }
  /** Above the buttons of these drums. */
  const over =
    (drums: readonly number[]): Pointing["at"] =>
    (board) => {
      const all = drums.map((i) => buttonOf(play, i, m.strips.length).x);
      const middle = all.reduce((sum, x) => sum + x, 0) / all.length;
      return { x: on(board, { x: middle, y: 0 }).x, y: inBoard(board, ".slot-holds").top };
    };
  const { drums } = advice;
  if (drums.some((i) => !game.held[i])) return { words, at: over(drums), below: false };
  const extra = game.held.flatMap((held, i) => (held && !drums.includes(i) ? [i] : []));
  if (extra.length > 0) {
    return { words: insteadOf(m, game, advice, extra), at: over(extra), below: false };
  }
  return { words: drums.length > 0 ? "Now pull the others again" : words, at: lever, below: true };
}

/** For somebody new: it points at the thing itself, and says why. */
export function Hint({
  play,
  hud,
  nudging,
  board,
}: {
  play: Play;
  hud: Hud;
  /** The arrows lie on the drums: nothing may lie over them. */
  nudging: boolean;
  board: RefObject<HTMLDivElement | null>;
}) {
  const box = useRef<HTMLParagraphElement>(null);
  usePlaces(play);
  const kind = useKind();
  const now = nudging ? null : pointing(kind, play, hud);
  useLayoutEffect(() => {
    const [el, all] = [box.current, board.current];
    if (!el || !all || !now) return;
    const { x, y } = now.at(all);
    const { offsetWidth: wide, offsetHeight: high } = el;
    const left = Math.max(EDGE, Math.min(all.clientWidth - wide - EDGE, x - wide / 2));
    el.style.left = `${left}px`;
    el.style.top = `${now.below ? y + APART : y - APART - high}px`;
    el.style.setProperty("--tip", `${Math.max(16, Math.min(wide - 16, x - left))}px`);
  });
  if (!now) return null;
  return (
    <p
      key={now.key ?? String(now.words)}
      ref={box}
      className="slot-hint"
      data-below={now.below}
      role="status"
    >
      {now.words}
    </p>
  );
}
