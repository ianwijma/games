"use client";
import { useFeedbackSource } from "@games/react";
import { useEffect, useRef, useState } from "react";
import { Hands } from "./Hands";
import { Meters } from "./Meters";
import "./no-brakes.css";
import { Panel } from "./Panel";
import { type Hud, type Play, startPlay } from "./play";
import { TopBar } from "./TopBar";

type State = { at: "loading" | "failed" } | { at: "play"; play: Play };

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
    <div className="rt-board nb">
      <div className="nb-view" ref={view} />
      {play && hud && (
        <>
          <Hands play={play} hud={hud} />
          {/* With the panel there, it has the points, and the way out stands in their place. */}
          {!hud.panel && <Meters play={play} hud={hud} />}
          {hud.mode === "rest" && (
            <button type="button" className="nb-rest" onClick={() => play.goOn()}>
              <span className="btn primary">Go on</span>
            </button>
          )}
          {hud.panel && <Panel play={play} hud={hud} switches={switches} />}
        </>
      )}
      <TopBar play={play} hud={hud} />
      {state.at === "loading" && (
        <p className="pill nb-wait" role="status">
          Starting the motor…
        </p>
      )}
      {state.at === "failed" && (
        <div className="paper slip nb-wait" role="alert">
          <h2>This browser cannot draw the road</h2>
          <p>It needs WebGL 2. Another browser or a newer one has it.</p>
        </div>
      )}
    </div>
  );
}
