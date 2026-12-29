"use client";
import { type ReactNode, type RefObject, useEffect, useId, useRef } from "react";
import {
  arrowTo,
  type Box,
  boxOf,
  cornersOf,
  type Dot,
  outline,
  type Placed,
  placeBubble,
} from "./bubble";
import type { Play } from "./play";
import { aboutOf } from "./school";

/** Free around the bubble, so it never touches the edge of the screen. */
const EDGE = 10;
/** The parts of the picture over the table that change, by their `data-part`. */
const PARTS = ["hole", "ring", "line", "head"] as const;

/**
 * Words that point at something on the table. What they are about stays light and the rest gets darker, and
 * an arrow goes there. It looks again for every picture, because cards move. Where the bubble stands is
 * decided once for every `id`, or it would walk about.
 */
export function Points({
  id,
  at,
  play,
  root,
  children,
}: {
  /** Which words these are. Null: nothing to say now. */
  id: string | null;
  /** What they are about: see `Step` in `school.ts`. */
  at: string;
  play: Play | null;
  root: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const mask = useId();
  const all = useRef<SVGSVGElement>(null);
  const bubble = useRef<HTMLDivElement>(null);

  // The cards come up as long as it is about them.
  useEffect(() => {
    if (!play || id === null) return;
    play.raise(aboutOf(at).cards);
    return () => play.raise([]);
  }, [play, id, at]);

  useEffect(() => {
    const [el, svg] = [root.current, all.current];
    if (!el || !svg || !play || id === null) return;
    const parts = PARTS.map((name) => svg.querySelector(`[data-part="${name}"]`));
    const about = aboutOf(at);
    const wanted = new Set(about.cards);
    let [frame, known, stands, placed] = [0, "", "", null as Placed | null];
    const look = () => {
      frame = requestAnimationFrame(look);
      const own = bubble.current;
      if (!own) return;
      const from = el.getBoundingClientRect();
      const box = (it: Element): Box => {
        const { left, top, right, bottom } = it.getBoundingClientRect();
        return {
          ...{ left: left - from.left, right: right - from.left },
          ...{ top: top - from.top, bottom: bottom - from.top },
        };
      };
      const find = (name: string) => [...el.querySelectorAll(name)].map(box);
      const [table, top, bar] = [find(".fp-labels")[0], find(".fp-top")[0], find(".fp-bar")[0]];
      const { offsetWidth: width, offsetHeight: height } = own;
      if (!table || !top || !bar || width === 0) return;

      // What there is to see, in three heaps: what the arrow may go to, what is light too, and the rest.
      const [aims, lit, rest]: [(readonly Dot[])[], (readonly Dot[])[], (readonly Dot[])[]] = [
        [],
        [],
        [],
      ];
      for (const { card, mine, corners } of play.lies()) {
        const is = wanted.has(card) || (mine && about.places.has("mine"));
        (is ? aims : rest).push(corners);
      }
      for (const it of el.querySelectorAll(".fp-name")) {
        const p = it.firstElementChild;
        if (!p) continue;
        const you = it.hasAttribute("data-you") && about.places.has("you");
        const heap = about.places.has("chances") ? aims : you ? lit : rest;
        heap.push(cornersOf(box(p), 3, 6));
      }
      for (const b of find(".fp-pot")) {
        (about.places.has("pot") ? aims : rest).push(cornersOf(b, 3, 10));
      }

      const targets = aims.map(boxOf);
      const room: Box = {
        ...{ left: table.left + EDGE, right: table.right - EDGE, top: top.bottom + 2 },
        // On a low screen the buttons stand beside the table.
        bottom: (bar.left < table.right - 1 ? bar.top : table.bottom) - 4,
      };
      const size = [width, height, ...Object.values(room)].map(Math.round).join();
      if (size !== stands || !placed) {
        stands = size;
        placed = placeBubble({ width, height }, room, targets, lit.map(boxOf), rest.map(boxOf));
      }
      const { left, top: high, to } = placed;
      const target = targets[to];
      const here = { left, top: high, right: left + width, bottom: high + height };
      const arrow = target ? arrowTo(here, target) : { line: "", head: "" };
      const light = outline([...aims, ...lit]);
      const paths = [light, light, arrow.line, arrow.head];
      const text = [stands, left, high, ...paths].join(";");
      if (text === known) return;
      known = text;
      own.style.transform = `translate(${left.toFixed(1)}px, ${high.toFixed(1)}px)`;
      own.dataset.placed = "";
      for (const [k, path] of parts.entries()) path?.setAttribute("d", paths[k] ?? "");
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [play, root, id, at]);

  return (
    <>
      <svg ref={all} className="fp-spot" data-on={id !== null || undefined} aria-hidden="true">
        <defs>
          <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill="#fff" />
            <path data-part="hole" fill="#000" />
          </mask>
        </defs>
        <g mask={`url(#${mask})`}>
          <rect className="fp-dark" width="100%" height="100%" />
          <path data-part="ring" className="fp-ring" />
        </g>
        <g key={id} className="fp-arrow">
          <path data-part="line" pathLength={1} />
          <path data-part="head" />
        </g>
      </svg>
      {id !== null && (
        <div key={id} ref={bubble} className="fp-bubble">
          <div className="paper">{children}</div>
        </div>
      )}
    </>
  );
}
