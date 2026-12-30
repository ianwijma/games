"use client";
import { type Box, cornersOf, type Dot, type Look, Pointer } from "@games/react";
import { type ReactNode, type RefObject, useCallback, useEffect } from "react";
import type { Play } from "./play";
import { aboutOf } from "./school";

/** Free around the bubble, so it never touches the edge of the screen. */
const EDGE = 10;

/** Words that point at something on the table: see `Pointer` in `@games/react`. This says where everything lies. */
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
  // The cards come up as long as it is about them.
  useEffect(() => {
    if (!play || id === null) return;
    play.raise(aboutOf(at).cards);
    return () => play.raise([]);
  }, [play, id, at]);

  const look = useCallback<Look>(
    (el, box) => {
      const about = aboutOf(at);
      const wanted = new Set(about.cards);
      const find = (name: string) => [...el.querySelectorAll(name)].map(box);
      const [table, top, bar] = [find(".fp-labels")[0], find(".fp-top")[0], find(".fp-bar")[0]];
      if (!play || !table || !top || !bar) return null;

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
      const room: Box = {
        ...{ left: table.left + EDGE, right: table.right - EDGE, top: top.bottom + 2 },
        // On a low screen the buttons stand beside the table.
        bottom: (bar.left < table.right - 1 ? bar.top : table.bottom) - 4,
      };
      return { room, aims, lit, rest };
    },
    [play, at],
  );
  return (
    <Pointer id={play ? id : null} look={look} root={root}>
      {children}
    </Pointer>
  );
}
