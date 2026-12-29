"use client";
import { canPlay, loadEngine } from "@games/chip-pusher";
import { CardBack, useFeedbackSource } from "@games/react";
import { useEffect, useRef, useState } from "react";
import { Bar, Over, TopBar } from "./Bars";
import "./coin-pusher.css";
import { Menu } from "./Menu";
import { type Hud, type Play, startPlay } from "./play";
import type { Way } from "./quota";
import { Switches } from "./Switches";
import { readSetup, SETUP, type Setup, writeSetup } from "./setup";
import { clearSave, readWay, writeWay } from "./store";
import { svgPaint } from "./svg-paint";
import { Touch } from "./Touch";

type State = { at: "loading" | "old" | "failed" } | { at: "play"; play: Play };

/**
 * The whole game: one player, one table, no room and no relay. `switches`: a player can put every part
 * of the machine on and off, and it stays that way on this device.
 */
export function CoinPusher({ switches = false }: { switches?: boolean }) {
  const board = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ at: "loading" });
  const [hud, setHud] = useState<Hud | null>(null);
  // Null until the page is there: the server does not know what this device chose.
  const [setup, setSetup] = useState<Setup | null>(null);
  const [way, setWay] = useState<Way>("endless");
  useEffect(() => {
    setWay(readWay());
    setSetup(switches ? readSetup() : SETUP);
  }, [switches]);

  // Another setup is another machine, and another way to play has a table of its own. What lay on the old one
  // was saved when it closed.
  useEffect(() => {
    const box = view.current;
    const card = back.current?.querySelector("svg");
    if (!box || !card || !setup) return;
    if (!canPlay()) return setState({ at: "old" });
    let gone = false;
    let play: Play | null = null;
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    box.append(canvas);
    void Promise.all([loadEngine(), svgPaint(card, 63, 88)])
      .then(([engine, paint]) => {
        if (gone) return;
        const now = startPlay(canvas, engine, paint, setup, way);
        play = now;
        setHud(now.hud);
        now.watch(() => setHud(now.hud));
        setState({ at: "play", play: now });
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setState({ at: "failed" });
      });
    return () => {
      gone = true;
      play?.dispose();
      canvas.remove();
    };
  }, [setup, way]);

  const play = state.at === "play" ? state.play : null;
  /** Also when the table did not load: then it may be the old one that is broken. */
  const newGame = () => {
    play?.discard();
    clearSave(way);
    // The same machine in a new object: it starts again, and finds no save.
    setSetup((own) => own && { ...own });
  };
  const goTo = (next: Way) => {
    // A game that is over is not one to come back to.
    if (hud?.run?.over) {
      play?.discard();
      clearSave(way);
    }
    writeWay(next);
    setWay(next);
  };

  // What goes along with the words of somebody who gives feedback.
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => play?.state() ?? { ...setup, screen: state.at },
  });

  // The machine fits between the bars, whatever the screen and however high they are.
  useEffect(() => {
    const el = board.current;
    if (!el || state.at !== "play") return;
    const place = () => {
      const { width, height, top, bottom } = el.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const edge = (name: string) => el.querySelector(name)?.getBoundingClientRect();
      state.play.resize(width, height, {
        top: (edge(".pusher-top")?.bottom ?? top) - top,
        bottom: bottom - (edge(".pusher-bar")?.top ?? bottom),
      });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    return () => watch.disconnect();
  }, [state]);

  return (
    <div className="rt-board pusher" ref={board}>
      <div className="pusher-view" ref={view} />
      {/* The card back of the site, as the picture for the cards on the table. */}
      <div ref={back} hidden>
        <CardBack width={504} height={704} />
      </div>
      {state.at === "play" && hud && (
        <>
          <Touch play={state.play} />
          <Bar play={state.play} hud={hud} />
        </>
      )}
      <TopBar hud={hud}>
        <Menu way={way} onWay={goTo} onNewGame={newGame}>
          {switches && setup && (
            <Switches
              setup={setup}
              onChange={(next) => {
                writeSetup(next);
                setSetup(next);
              }}
            />
          )}
        </Menu>
      </TopBar>
      {hud?.run?.over && <Over run={hud.run} onAgain={newGame} onEndless={() => goTo("endless")} />}
      {state.at === "loading" && (
        <p className="pill pusher-wait" role="status">
          Setting the table…
        </p>
      )}
      {state.at === "old" && (
        <div className="paper slip pusher-wait" role="alert">
          <h2>This browser is too old</h2>
          <p>The coin pusher needs a newer one. On an iPhone that is iOS 16.4 or later.</p>
        </div>
      )}
      {state.at === "failed" && (
        <div className="paper slip pusher-wait" role="alert">
          <h2>The table did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
