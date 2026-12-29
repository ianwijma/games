"use client";
import { loadEngine } from "@games/chip-pusher";
import { Facts, FeedbackButton, SoundToggle, useFeedbackSource } from "@games/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { worth } from "./game";
import { OneOf } from "./OneOf";
import { isBetter, quotaOf, WAYS, type Way } from "./quota";
import { Settings } from "./Settings";
import { Sure } from "./Sure";
import { LEVELS, offIn, readSetup, SETUP, type Setup, writeSetup } from "./setup";
import { clearSave, readBest, readSave, readWay, type Save, writeWay } from "./store";

const NAMES: Record<Way, string> = { endless: "Endless", quota: "Quota" };
const ABOUT: Record<Way, string> = {
  endless: "Your table stays for days.",
  quota: "Reach the points of every round before your chips are gone. Big pushes count more.",
};

const number = (n: number) => n.toLocaleString("en");

/** What there is to come back to, and the machine it is on. */
function factsOf({ game, setup }: Save): (readonly [string, string])[] {
  const { run, rack, pot } = game;
  const off = offIn(setup);
  return [
    ...(run
      ? ([
          ["Round", number(run.round)],
          ["Points", `${number(run.points)} of ${number(quotaOf(run.round))}`],
        ] as const)
      : []),
    ["Chips", `${number(rack.length)}, worth ${number(worth(rack))}`],
    ["Jackpot", number(worth(pot))],
    ["How hard is it", LEVELS[setup.level].name],
    ...(off.length > 0 ? ([["Off", off.join(", ")]] as const) : []),
  ];
}

/**
 * Before you play: how, and on what machine. As the lobby of every other game, but for one player and on
 * this device only, so without a code or seats. Both ways to play keep a game of their own, and a game that
 * is going keeps the machine it was started on: what you set here is for the next one.
 */
export function Lobby({ title, onPlay }: { title: string; onPlay(way: Way, setup: Setup): void }) {
  // Null until the page is there: the server does not know what this device chose.
  const [way, setWay] = useState<Way | null>(null);
  const [setup, setSetup] = useState<Setup>(SETUP);
  // Not while it renders: a table that just closed writes its save after that, and before this.
  useEffect(() => {
    setWay(readWay());
    setSetup(readSetup());
    // It is there by the time somebody presses Start. When it fails, the table says so.
    loadEngine().catch(() => {});
  }, []);
  const [going, best] = useMemo(() => {
    const save = way && readSave(way);
    // A game that is over is not one to come back to.
    return [save && !save.game.run?.over ? save : null, way === "quota" ? readBest() : null];
  }, [way]);
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();

  useFeedbackSource({ state: () => ({ ...setup, screen: "lobby", way: way ?? "" }) });

  const start = () => {
    if (!way) return;
    clearSave(way);
    onPlay(way, setup);
  };
  return (
    <div className="pusher-lobby">
      <h1 className="felt-label nowrap">{title} · lobby</h1>
      {way && (
        <>
          <div className="pusher-slips">
            <section className="paper slip">
              <OneOf
                title="How you play"
                all={WAYS.map((one) => [one, NAMES[one]])}
                now={way}
                onChange={(next) => {
                  writeWay(next);
                  setWay(next);
                }}
              />
              <p className="muted">{ABOUT[way]}</p>
              {/* Not when it is this very game, or no more than how every game begins. */}
              {best && isBetter(best, going?.game.run ?? { round: 1, points: 0 }) && (
                <p className="muted">
                  Your best: round {best.round}, with {number(best.points)} points.
                </p>
              )}
              {going && (
                <>
                  <h2>Your game</h2>
                  <Facts facts={factsOf(going)} />
                </>
              )}
            </section>
            <section className="paper slip">
              <h2>{going ? "Settings for a new game" : "Settings"}</h2>
              <Settings
                setup={setup}
                onChange={(next) => {
                  writeSetup(next);
                  setSetup(next);
                }}
              />
            </section>
            <section className="paper slip">
              <h2>On this device</h2>
              <SoundToggle />
              <FeedbackButton />
            </section>
          </div>
          <div className="row actions sticky-bar">
            <span className="grow" />
            {going && (
              <button type="button" className="btn" onClick={() => sheet.current?.showModal()}>
                New game
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              onClick={going ? () => onPlay(way, going.setup) : start}
            >
              {going ? "Keep playing" : "Start"}
            </button>
          </div>
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself */}
          <dialog
            ref={sheet}
            className="paper slip pusher-menu"
            aria-label="New game"
            onClick={(e) => e.target === e.currentTarget && close()}
          >
            <div>
              <Sure way={way} onKeep={close} onNew={start} />
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}
