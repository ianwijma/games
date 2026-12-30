"use client";
import { Bar } from "@games/react/solo";
import { useEffect, useRef } from "react";
import { type Cleared, nextTool, type Progress, TOOLS, type Tool, total } from "./game";
import type { Hud } from "./play";
import { Stars } from "./ShelfSheet";
import { ToolIcon } from "./Tools";

const turns = (n: number) => `${n} ${n === 1 ? "turn" : "turns"}`;

/** How it went, what is new, and the way on. It lies low, so you still see what fell. */
export function Over({
  hud,
  news,
  progress,
  best,
  onNext,
  onAgain,
  onTake,
}: {
  hud: Hud;
  /** What clearing it changed. Null when cans still stand. */
  news: Cleared | null;
  progress: Progress;
  /** With so many turns you get three stars here. */
  best: number;
  /** Null when there is no next one that is open. */
  onNext: (() => void) | null;
  onAgain: () => void;
  onTake: (tool: Tool) => void;
}) {
  const go = useRef<HTMLButtonElement>(null);
  // Space and Enter go on, and somebody who hears the page is told where they are.
  useEffect(() => {
    // No ring around it: nobody went there with a key. (TypeScript does not know that option yet.)
    const quietly: FocusOptions & { focusVisible: boolean } = {
      ...{ preventScroll: true, focusVisible: false },
    };
    go.current?.focus(quietly);
  }, []);
  const { over } = hud;
  if (!over) return null;
  const won = "stars" in over;
  const next = nextTool(progress);
  const main = won && onNext ? onNext : onAgain;
  return (
    <section className="paper solo-panel unc-over" aria-label={won ? "All down" : "Not all down"}>
      {won && <Stars many={over.stars} />}
      <h1>{won ? "All down!" : over.left === 1 ? "One can left!" : `${over.left} cans left`}</h1>
      <p className="solo-soft">
        {won
          ? over.stars === 3
            ? `With ${turns(hud.used)}. That is as good as it gets.`
            : `With ${turns(hud.used)}. Three stars with ${best}.`
          : "So close. The cans are back in a blink."}
      </p>
      {news?.tools.map((tool) => (
        <div key={tool.id} className="solo-won" role="status">
          <ToolIcon id={tool.id} />
          <span>
            <b>{tool.name}</b>
            <br />
            {tool.says}
          </span>
          <button type="button" className="btn small" onClick={() => onTake(tool)}>
            Take it
          </button>
        </div>
      ))}
      {news?.place && (
        <p className="solo-won" role="status">
          <span>
            A new place is open: <b>{news.place}</b>
          </span>
        </p>
      )}
      {next && next === TOOLS[1] && (
        // Until the first one is theirs nobody knows what stars are for.
        <p className="unc-why">★ Stars open new balls and guns.</p>
      )}
      {next && (
        <div className="solo-next">
          <span>
            Next: <b>{next.name}</b>
          </span>
          <span>★ {next.stars - total(progress)} to go</span>
          <Bar part={total(progress) / next.stars} />
        </div>
      )}
      <div className="solo-go">
        <button ref={go} type="button" className="btn primary" onClick={main}>
          {won && onNext ? "Next shelf" : "Again"}
        </button>
        {won && onNext ? (
          <button type="button" className="btn" onClick={onAgain}>
            Again
          </button>
        ) : (
          <button type="button" className="btn" disabled={!onNext} onClick={() => onNext?.()}>
            Next shelf
          </button>
        )}
      </div>
    </section>
  );
}
