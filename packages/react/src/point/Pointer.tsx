"use client";
import { type ReactNode, type RefObject, useEffect, useId, useRef } from "react";
import { arrowTo, type Box, boxOf, type Dot, outline, type Placed, placeBubble } from "./bubble";

/** The parts of the picture over the game that change, by their `data-part`. */
const PARTS = ["hole", "ring", "line", "head"] as const;

/** What there is to see at this moment, each as its corners, and where the bubble may stand. */
export interface Sight {
  room: Box;
  /** What the words are about: the arrow goes to one of these. */
  aims: readonly (readonly Dot[])[];
  /** What stays light too. */
  lit: readonly (readonly Dot[])[];
  /** What the bubble had better not cover. */
  rest: readonly (readonly Dot[])[];
}
/** Looks where everything is now, in pixels of `el`. `box` says it of something on the page. Null: not to be seen yet. */
export type Look = (el: HTMLElement, box: (it: Element) => Box) => Sight | null;

/**
 * Words that point at something in a game, for a tutorial. What they are about stays light and the rest gets
 * darker, and an arrow goes there. It looks again for every picture, because things move. Where the bubble
 * stands is decided once for every `id`, or it would walk about.
 */
export function Pointer({
  id,
  look,
  root,
  children,
}: {
  /** Which words these are. Null: nothing to say now. */
  id: string | null;
  /** It has to stay the same function as long as it looks at the same things. */
  look: Look;
  root: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const mask = useId();
  const all = useRef<SVGSVGElement>(null);
  const bubble = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const [el, svg] = [root.current, all.current];
    if (!el || !svg || id === null) return;
    const parts = PARTS.map((name) => svg.querySelector(`[data-part="${name}"]`));
    let [frame, known, stands, placed] = [0, "", "", null as Placed | null];
    const again = () => {
      frame = requestAnimationFrame(again);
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
      const { offsetWidth: width, offsetHeight: height } = own;
      const sight = width > 0 ? look(el, box) : null;
      if (!sight) return;
      const { room, aims, lit, rest } = sight;
      const targets = aims.map(boxOf);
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
    again();
    return () => cancelAnimationFrame(frame);
  }, [look, root, id]);

  return (
    <>
      <svg ref={all} className="point-spot" data-on={id !== null || undefined} aria-hidden="true">
        <defs>
          <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill="#fff" />
            <path data-part="hole" fill="#000" />
          </mask>
        </defs>
        <g mask={`url(#${mask})`}>
          <rect className="point-dark" width="100%" height="100%" />
          <path data-part="ring" className="point-ring" />
        </g>
        <g key={id} className="point-arrow">
          <path data-part="line" pathLength={1} />
          <path data-part="head" />
        </g>
      </svg>
      {id !== null && (
        <div key={id} ref={bubble} className="point-bubble">
          <div className="paper">{children}</div>
        </div>
      )}
    </>
  );
}
