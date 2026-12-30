"use client";
import { useFeedbackSource } from "@games/react";
import { SoloMenu, SoloTop } from "@games/react/solo";
import { useEffect, useRef, useState } from "react";
import { Hands } from "./Hands";
import { Meters } from "./Meters";
import "./no-brakes.css";
import { Panel } from "./Panel";
import { type Hud, type Play, startPlay } from "./play";

type State = { at: "loading" | "failed" } | { at: "play"; play: Play };

const RULES = [
  {
    what: "Tap left or right, or swipe:",
    how: "one lane. Keys work too: the arrows, or A and D",
  },
  {
    what: "Wait with it.",
    how: "The later you go out of the way, the faster you are and the more a metre counts",
  },
  { what: "Scrape a car,", how: "and the police comes. Another bump, and it is over" },
  { what: "Behind a van or a truck", how: "the lane is always free" },
] as const;

/**
 * The whole game: one player on their own device, no room and no relay. `switches`: a player can take every
 * car and every street without driving for it.
 */
export function NoBrakes({ switches = false }: { switches?: boolean }) {
  const view = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ at: "loading" });
  const [hud, setHud] = useState<Hud | null>(null);

  useEffect(() => {
    const box = view.current;
    if (!box) return;
    let play: Play;
    try {
      play = startPlay(box, { switches });
    } catch (error) {
      // No WebGL 2: an old browser, or a graphics card that is not allowed.
      console.error(error);
      return setState({ at: "failed" });
    }
    setHud(play.hud);
    const stop = play.watch(() => setHud(play.hud));
    const size = () => play.resize(box.clientWidth, box.clientHeight);
    size();
    const watch = new ResizeObserver(size);
    watch.observe(box);
    setState({ at: "play", play });
    return () => {
      stop();
      watch.disconnect();
      play.dispose();
    };
  }, [switches]);

  const play = state.at === "play" ? state.play : null;
  // What goes along with the words of somebody who gives feedback.
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => play?.state() ?? { screen: state.at },
  });

  return (
    <div className="rt-board solo nb">
      <div className="solo-view" ref={view} />
      {play && hud && (
        <>
          <Hands play={play} hud={hud} />
          {/* With the panel there, it has the points. Then and while you rest, the way out stands in their place. */}
          {!hud.panel && hud.mode !== "rest" && <Meters play={play} hud={hud} />}
          {hud.mode === "rest" && (
            <button type="button" className="solo-rest" onClick={() => play.goOn()}>
              <span className="btn primary">Go on</span>
            </button>
          )}
          {hud.panel && <Panel play={play} hud={hud} switches={switches} />}
        </>
      )}
      {/* The points stand where these are, until the panel comes. */}
      {!(hud?.mode === "over" && !hud.panel) && (
        <SoloTop
          onRest={hud?.mode === "drive" ? () => play?.rest() : undefined}
          menu={
            <SoloMenu
              rules={RULES}
              loses="Your records, goals, cars and streets are gone for good."
              shaking={
                hud
                  ? { name: "Shaking and wind", on: !hud.calm, set: (on) => play?.setCalm(!on) }
                  : undefined
              }
              onStartOver={play ? () => play.startOver() : undefined}
            />
          }
        />
      )}
      {state.at === "loading" && (
        <p className="pill solo-wait" role="status">
          Starting the motor…
        </p>
      )}
      {state.at === "failed" && (
        <div className="paper slip solo-wait" role="alert">
          <h2>This browser cannot draw the road</h2>
          <p>It needs WebGL 2. Another browser or a newer one has it.</p>
        </div>
      )}
    </div>
  );
}
