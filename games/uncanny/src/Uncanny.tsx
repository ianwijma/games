"use client";
import { useFeedbackSource } from "@games/react";
import { SoloMenu, SoloTop } from "@games/react/solo";
import { canPlay, type Engine, loadEngine } from "@games/tumble";
import { type FullShelf, SHELVES } from "@games/tumble/cans";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Cleared,
  clear,
  isOpen,
  newProgress,
  type Progress,
  type Tool,
  toolOf,
  total,
} from "./game";
import { Over } from "./Over";
import { type Hud, type Play, startPlay } from "./play";
import { Ring } from "./Ring";
import { AllShelves } from "./ShelfSheet";
import { readSave, writeSave } from "./store";
import { BallsTip } from "./Tips";
import { Tools } from "./Tools";
import "./uncanny.css";

const RULES = [
  { what: "The ring", how: "goes where your thumb goes. Let go to throw." },
  { what: "A can is down", how: "when it lies on its side or fell off its shelf." },
  { what: "Fewer turns", how: "is more stars, and stars bring new balls and guns." },
  { what: "Stuck?", how: "You may always go past one shelf. Another ball may do it later." },
];
const shelfOf = (n: number) => SHELVES[n] as FullShelf;
/** On a low, wide screen everything stands beside the stall and not over it. As in the stylesheet. */
const BESIDE = "(orientation: landscape) and (max-height: 560px)";

/** The whole game: one player, thirty shelves, no room and no relay. `switches`: a preview, where all may be open. */
export function Uncanny({ switches = false }: { switches?: boolean }) {
  const [state, setState] = useState<"loading" | "old" | "failed" | Engine>("loading");
  // Read in the browser only: the page itself is made without one.
  const [progress, setProgress] = useState<Progress | null>(null);
  const [everything, setEverything] = useState(false);
  useEffect(() => {
    setProgress(readSave());
    if (!canPlay()) return setState("old");
    loadEngine().then(setState, (error: unknown) => {
      console.error(error);
      setState("failed");
    });
  }, []);
  const keep = useCallback((next: Progress) => {
    setProgress(next);
    writeSave(next);
  }, []);

  if (typeof state === "string" || !progress) {
    return (
      <div className="rt-board solo unc">
        <SoloTop />
        {state === "old" ? (
          <div className="paper slip solo-wait" role="alert">
            <h2>This browser is too old</h2>
            <p>The cans need a newer one. On an iPhone that is iOS 16.4 or later.</p>
          </div>
        ) : state === "failed" ? (
          <div className="paper slip solo-wait" role="alert">
            <h2>The cans did not load</h2>
            <button type="button" className="btn primary block" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="pill solo-wait" role="status">
            Stacking the cans…
          </p>
        )}
      </div>
    );
  }
  return (
    <Stall
      // Another place is another stall, with a picture of its own.
      key={shelfOf(progress.shelf).place.id}
      engine={state}
      progress={progress}
      keep={keep}
      everything={{ on: everything, ...(switches && { set: setEverything }) }}
    />
  );
}

function Stall({
  engine,
  progress,
  keep,
  everything,
}: {
  engine: Engine;
  progress: Progress;
  keep: (next: Progress) => void;
  everything: { on: boolean; set?: (on: boolean) => void };
}) {
  const board = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [news, setNews] = useState<Cleared | null>(null);
  const [failed, setFailed] = useState(false);
  /** How often a shelf was begun: then the ring goes back to the middle. */
  const [goes, setGoes] = useState(0);
  const now = useRef(progress);
  now.current = progress;

  useEffect(() => {
    const box = view.current;
    if (!box) return;
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    box.append(canvas);
    let own: Play | null = null;
    try {
      own = startPlay(canvas, engine, shelfOf(now.current.shelf), {
        tool: toolOf(now.current.tool),
        cleared(stars) {
          const next = { ...now.current, stars: [...now.current.stars] };
          setNews(clear(next, next.shelf, stars));
          keep(next);
        },
      });
      const started = own;
      setHud(started.hud);
      started.watch(() => setHud(started.hud));
      setPlay(started);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    return () => {
      own?.dispose();
      canvas.remove();
    };
  }, [engine, keep]);

  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => ({ ...play?.state(), stars: total(progress), shelfNumber: progress.shelf + 1 }),
  });

  // The stall fits between the bars, whatever the screen and however high they are.
  useEffect(() => {
    const el = board.current;
    if (!el || !play) return;
    const beside = window.matchMedia(BESIDE);
    const place = () => {
      const { width, height, top, bottom } = el.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const edge = (name: string) => el.querySelector(name)?.getBoundingClientRect();
      play.resize(width, height, {
        top: beside.matches ? 6 : (edge(".solo-top")?.bottom ?? top) - top,
        bottom: beside.matches ? 6 : bottom - (edge(".unc-bar")?.top ?? bottom),
      });
      const balls = play.counter();
      el.style.setProperty("--balls-x", `${balls.x}px`);
      el.style.setProperty("--balls-y", `${balls.y}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    return () => watch.disconnect();
  }, [play]);

  const go = useCallback(
    (shelf: number) => {
      const before = shelfOf(now.current.shelf);
      setNews(null);
      setGoes((n) => n + 1);
      keep({ ...now.current, shelf });
      // In another place the whole stall is made again.
      if (shelfOf(shelf).place.id === before.place.id) play?.open(shelfOf(shelf));
    },
    [play, keep],
  );
  const take = useCallback(
    (tool: Tool) => {
      play?.take(tool);
      if (play?.hud.tool.id === tool.id) keep({ ...now.current, tool: tool.id });
    },
    [play, keep],
  );
  const again = useCallback(() => go(now.current.shelf), [go]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "r" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("dialog, input, textarea")) return;
      again();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [again]);

  const next = progress.shelf + 1;
  const mayGo = next < SHELVES.length && (everything.on || isOpen(progress, next));
  const shelf = shelfOf(progress.shelf);
  const active = hud !== null && !hud.over && hud.turns > 0;
  /** Somebody who never played: told what to do while they do it. */
  const first = total(progress) === 0 && progress.shelf === 0;
  return (
    <div className="rt-board solo unc" ref={board}>
      <div className="solo-view" ref={view} />
      {play && hud && (
        <>
          <Ring play={play} shelf={goes} active={active} hint={first && hud.used === 0} />
          {first && active && hud.used === 1 && <BallsTip best={shelf.best} />}
          <Tools progress={progress} hud={hud} everything={everything.on} onTake={take} />
        </>
      )}
      <SoloTop
        menu={
          <span className="unc-menu">
            <button
              type="button"
              className="solo-round"
              aria-label="Again"
              aria-disabled={!hud || hud.used === 0}
              onClick={() => hud && hud.used > 0 && again()}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path
                  d="M19 12a7 7 0 1 1-2.200-5.100M19 3.500V8h-4.500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <SoloMenu
              rules={RULES}
              loses="All your stars are gone for good, and so are the balls and guns that they brought."
              onStartOver={() => {
                keep(newProgress());
                setNews(null);
                if (shelf.place.id === shelfOf(0).place.id) {
                  play?.take(toolOf("leather"));
                  play?.open(shelfOf(0));
                }
              }}
            />
          </span>
        }
      />
      <AllShelves progress={progress} everything={everything} onGo={go}>
        {hud && (
          <small aria-live="polite">
            {hud.cans} {hud.cans === 1 ? "can" : "cans"} · {hud.turns}{" "}
            {hud.turns === 1 ? "turn" : "turns"}
          </small>
        )}
      </AllShelves>
      {hud?.over && (
        <Over
          hud={hud}
          news={news}
          progress={progress}
          best={shelf.best}
          onNext={mayGo ? () => go(next) : null}
          onAgain={again}
          onTake={(tool) => {
            take(tool);
            if (mayGo) go(next);
            else again();
          }}
        />
      )}
      {failed && (
        <div className="paper slip solo-wait" role="alert">
          <h2>No picture</h2>
          <p>This browser cannot draw the stall. Another one may.</p>
        </div>
      )}
    </div>
  );
}
