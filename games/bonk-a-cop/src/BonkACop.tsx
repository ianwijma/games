"use client";
import { useFeedbackSource } from "@games/react";
import { SoloMenu, SoloTop } from "@games/react/solo";
import { useCallback, useEffect, useRef, useState } from "react";
import { Hands } from "./Hands";
import { Meters } from "./Meters";
import "./bonk-a-cop.css";
import { Panel } from "./Panel";
import { type Hud, type Play, startPlay } from "./play";

type State = { at: "loading" | "failed" } | { at: "play"; play: Play };

const RULES = [
  { what: "Tap a head.", how: "The higher he climbs, the more he is worth: 10, 20, 50 or 100" },
  { what: "Who gets out", how: "costs a heart. A helmet takes two bonks" },
  { what: "Let the nurse out.", how: "She gives you a heart back" },
  { what: "A gold cap", how: "is worth twice, and makes the others climb faster" },
  { what: "The big button", how: "hits everybody at once. 50 and 100 load it" },
  {
    what: "Keys:",
    how: "Q W E, A S D and Z X C as the holes lie, or a block of numbers. Space is the button",
  },
] as const;

/**
 * The whole game: one player on their own device, no room and no relay. `switches`: a player can take every hammer, hat and machine
 * without playing for it.
 */
export function BonkACop({ switches = false }: { switches?: boolean }) {
  const view = useRef<HTMLDivElement>(null);
  /** How much of the picture the panel covers, in CSS pixels. */
  const covered = useRef(0);
  const fit = useRef(() => {});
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
    fit.current = () => play.resize(box.clientWidth, box.clientHeight, covered.current);
    fit.current();
    const watch = new ResizeObserver(() => fit.current());
    watch.observe(box);
    setState({ at: "play", play });
    return () => {
      stop();
      watch.disconnect();
      // The panel goes after this, and it still says that it covers nothing any more.
      fit.current = () => {};
      play.dispose();
    };
  }, [switches]);

  const play = state.at === "play" ? state.play : null;
  // What goes along with the words of somebody who gives feedback.
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => play?.state() ?? { screen: state.at },
  });
  const covers = useCallback((height: number) => {
    if (covered.current === height) return;
    covered.current = height;
    fit.current();
  }, []);

  return (
    <div className={`rt-board solo bk${hud?.panel ? " panelled" : ""}`}>
      <div className="bk-place">
        <div className="solo-view" ref={view} />
        {play && hud && (
          <>
            <Hands play={play} hud={hud} />
            {/* With the panel there, it has the points, and the way out stands in their place. */}
            {!hud.panel && <Meters play={play} hud={hud} />}
          </>
        )}
      </div>
      {play && hud?.mode === "rest" && (
        <button type="button" className="solo-rest" onClick={() => play.goOn()}>
          <span className="btn primary">Go on</span>
        </button>
      )}
      {play && hud?.panel && <Panel play={play} hud={hud} switches={switches} onHeight={covers} />}
      {/* The points stand where these are, until the panel comes. */}
      {!(hud?.mode === "over" && !hud.panel) && (
        <SoloTop
          onRest={hud?.mode === "play" ? () => play?.rest() : undefined}
          menu={
            <SoloMenu
              rules={RULES}
              loses="Your record, goals, hammers, hats and machines are gone for good."
              shaking={hud ? { on: !hud.calm, set: (on) => play?.setCalm(!on) } : undefined}
              onStartOver={play ? () => play.startOver() : undefined}
            />
          }
        />
      )}
      {state.at === "loading" && (
        <p className="pill solo-wait" role="status">
          Waking them up…
        </p>
      )}
      {state.at === "failed" && (
        <div className="paper slip solo-wait" role="alert">
          <h2>This browser cannot draw the machine</h2>
          <p>It needs WebGL 2. Another browser or a newer one has it.</p>
        </div>
      )}
    </div>
  );
}
