"use client";
import { canPlay, loadEngine } from "@games/claw";
import { useFeedbackSource } from "@games/react";
import { useEffect, useRef, useState } from "react";
import { Bar } from "./Bar";
import "./claw-machine.css";
import { Menu } from "./Menu";
import { type Pictures, pictures } from "./pictures";
import { type Hud, type Play, startPlay } from "./play";
import { Shelf } from "./Shelf";
import { clearSave } from "./store";
import { TopBar } from "./TopBar";
import { View } from "./View";
import { Won } from "./Won";

type State = { at: "loading" | "old" | "failed" } | { at: "play"; play: Play; pictures: Pictures };

/** On a low, wide screen the controls stand beside the machine and not below it. As in the stylesheet. */
const BESIDE = "(orientation: landscape) and (max-height: 560px)";

/** The whole game: one player, one machine, no room and no relay. */
export function ClawMachine() {
  const board = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ at: "loading" });
  const [hud, setHud] = useState<Hud | null>(null);
  /** Another number is another game. */
  const [round, setRound] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new round starts everything again
  useEffect(() => {
    const box = view.current;
    if (!box) return;
    if (!canPlay()) return setState({ at: "old" });
    let gone = false;
    let play: Play | null = null;
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    box.append(canvas);
    void loadEngine()
      .then((engine) => {
        if (gone) return;
        const all = pictures();
        const now = startPlay(canvas, engine);
        play = now;
        setHud(now.hud);
        now.watch(() => setHud(now.hud));
        setState({ at: "play", play: now, pictures: all });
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
  }, [round]);

  const play = state.at === "play" ? state.play : null;
  /** Also when the machine did not load: then it may be the old game that is broken. */
  const startOver = () => {
    play?.discard();
    clearSave();
    setState({ at: "loading" });
    setRound((n) => n + 1);
  };

  // What goes along with the words of somebody who gives feedback.
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => play?.state() ?? { screen: state.at },
  });

  // The machine fits between the bars, whatever the screen and however high they are.
  useEffect(() => {
    const el = board.current;
    if (!el || !play) return;
    const beside = window.matchMedia(BESIDE);
    const place = () => {
      const { width, height, top, bottom } = el.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const edge = (name: string) => el.querySelector(name)?.getBoundingClientRect();
      play.resize(width, height, {
        top: beside.matches ? 6 : (edge(".claw-top")?.bottom ?? top) - top,
        bottom: beside.matches ? 6 : bottom - (edge(".claw-bar")?.top ?? bottom),
      });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    return () => watch.disconnect();
  }, [play]);

  return (
    <div className="rt-board claw" ref={board}>
      <div className="claw-view" ref={view} />
      {state.at === "play" && hud && (
        <>
          <View play={state.play} />
          <Won play={state.play} pictures={state.pictures} />
          <Bar play={state.play} hud={hud} />
        </>
      )}
      <TopBar>
        {state.at === "play" && hud && <Shelf hud={hud} pictures={state.pictures} />}
        <Menu onRefill={play ? () => play.refill() : null} onStartOver={startOver} />
      </TopBar>
      {state.at === "loading" && (
        <p className="pill claw-wait" role="status">
          Filling the box…
        </p>
      )}
      {state.at === "old" && (
        <div className="paper slip claw-wait" role="alert">
          <h2>This browser is too old</h2>
          <p>The claw machine needs a newer one. On an iPhone that is iOS 16.4 or later.</p>
        </div>
      )}
      {state.at === "failed" && (
        <div className="paper slip claw-wait" role="alert">
          <h2>The machine did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
