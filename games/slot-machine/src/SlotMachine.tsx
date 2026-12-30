"use client";
import { useFeedbackSource } from "@games/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Bar } from "./Bar";
import { Book } from "./Book";
import { Card } from "./Card";
import { End } from "./End";
import { Hint } from "./Hint";
import { type Kind, KindContext } from "./kind";
import { Menu } from "./Menu";
import { fruitKind } from "./machines/fruit-kind";
import { type Hud, type Play, startPlay } from "./play";
import "./slot-machine.css";
import { clearSave } from "./store";
import { TopBar } from "./TopBar";
import { View } from "./View";

/** The whole game: one player, one machine, no room and no relay. `kind`: which machine, and it stays that one. */
export function SlotMachine({ kind = fruitKind }: { kind?: Kind }) {
  const board = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [failed, setFailed] = useState(false);
  const [nudging, setNudging] = useState(false);
  /** Another number is another game. */
  const [round, setRound] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new round starts everything again
  useEffect(() => {
    const box = view.current;
    if (!box) return;
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    box.prepend(canvas);
    let own: Play | null = null;
    let watch: ResizeObserver | null = null;
    try {
      const now = startPlay(kind, canvas, { width: box.clientWidth, height: box.clientHeight });
      own = now;
      now.watch(() => setHud(now.hud));
      const place = () => {
        const { clientWidth: width, clientHeight: height } = box;
        if (width > 0 && height > 0) now.resize(width, height);
      };
      place();
      watch = new ResizeObserver(place);
      watch.observe(box);
      setHud(now.hud);
      setPlay(now);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    return () => {
      watch?.disconnect();
      own?.dispose();
      canvas.remove();
      setPlay(null);
    };
  }, [round]);

  /** Also when the machine did not start: then it may be the old game that is broken. */
  const startOver = () => {
    play?.discard();
    clearSave(kind);
    setFailed(false);
    setNudging(false);
    setRound((n) => n + 1);
  };

  // What goes along with the words of somebody who gives feedback.
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => play?.state() ?? { screen: failed ? "failed" : "loading" },
  });

  const ready = play && hud;
  return (
    <KindContext value={kind}>
      <div className="rt-board slot" ref={board} style={kind.style.page as CSSProperties}>
        <TopBar>
          {hud && <Book records={hud.records} />}
          <Menu
            onTeach={play ? () => play.teach() : null}
            onRig={(what) => play?.rig(what)}
            onStartOver={startOver}
          />
        </TopBar>
        <div className="slot-card">
          {ready && <Card hud={hud} onTick={(square) => play.tick(square)} />}
        </div>
        <div className="slot-view" ref={view}>
          {ready && (
            <View play={play} hud={hud} nudging={nudging} onNudged={() => setNudging(false)} />
          )}
          {failed && (
            <div className="paper slip slot-wait" role="alert">
              <h2>The machine did not start</h2>
              <p>This game draws in 3D, and this browser cannot do that.</p>
              <button type="button" className="btn primary block" onClick={() => location.reload()}>
                Try again
              </button>
            </div>
          )}
        </div>
        <div className="slot-bar">
          {ready && <Bar play={play} hud={hud} nudging={nudging} onNudging={setNudging} />}
        </div>
        {ready && (
          <>
            <Hint play={play} hud={hud} nudging={nudging} board={board} />
            <End play={play} hud={hud} />
          </>
        )}
      </div>
    </KindContext>
  );
}
