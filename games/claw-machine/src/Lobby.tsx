"use client";
import { loadEngine } from "@games/claw";
import { Facts, FeedbackButton, OneOf, SoundToggle, useFeedbackSource } from "@games/react";
import { useEffect, useMemo, useState } from "react";
import { found, newShelf, PLAYS, type Shelf, WAYS, type Way } from "./game";
import { toysOf } from "./Over";
import { Settings } from "./Settings";
import { CHOICE, type Choice, nameOf, type Setup, setupOf } from "./setup";
import {
  clearSave,
  readBest,
  readChoice,
  readSave,
  readShelf,
  readWay,
  type Save,
  writeChoice,
  writeWay,
} from "./store";
import { TOYS } from "./toys";

const NAMES: Record<Way, string> = { endless: "Endless", plays: `${PLAYS} plays` };
const ABOUT: Record<Way, string> = {
  endless: "Play as long as you like.",
  plays: `You have ${PLAYS} plays. How many toys can you win?`,
};

/** What there is to come back to. */
const factsOf = ({ run, toys, setup }: Save): (readonly [string, string])[] => [
  ...(run
    ? ([
        ["Plays left", `${run.left} of ${PLAYS}`],
        ["Won", toysOf(run.won)],
      ] as const)
    : ([["In the box", toysOf(toys)]] as const)),
  ["Difficulty", nameOf(setup.level)],
];

/**
 * Before you play: how, and on what machine. As the lobby of every other game, but for one player and on
 * this device only, so without a code or seats. Both ways to play keep a game of their own, and a game that
 * is going keeps the machine it was started on: what you set here is for the next one.
 */
export function Lobby({ title, onPlay }: { title: string; onPlay(way: Way, setup: Setup): void }) {
  // Null until the page is there: the server does not know what this device chose.
  const [way, setWay] = useState<Way | null>(null);
  const [choice, setChoice] = useState<Choice>(CHOICE);
  const [shelf, setShelf] = useState<Shelf>(newShelf);
  // Not while it renders: a machine that just closed writes its save after that, and before this.
  useEffect(() => {
    setWay(readWay());
    setChoice(readChoice());
    setShelf(readShelf());
    // It is there by the time somebody presses Start. When it fails, the machine says so.
    loadEngine().catch(() => {});
  }, []);
  const going = useMemo(() => way && readSave(way), [way]);
  const setup = setupOf(choice);
  const best = way === "plays" ? readBest(setup.level) : null;

  useFeedbackSource({ state: () => ({ ...setup, screen: "lobby", way: way ?? "" }) });

  const start = () => {
    if (!way) return;
    clearSave(way);
    onPlay(way, setup);
  };
  return (
    <div className="solo-lobby">
      <h1 className="felt-label nowrap">{title} · lobby</h1>
      {way && (
        <>
          <div className="solo-slips">
            <section className="paper slip">
              <OneOf
                title="How you play"
                all={WAYS.map((one) => [one, NAMES[one]] as const)}
                now={way}
                onChange={(next) => {
                  writeWay(next);
                  setWay(next);
                }}
              />
              <p className="muted">{ABOUT[way]}</p>
              {best ? (
                <p className="muted">
                  Your best on {nameOf(setup.level)}: {toysOf(best)}.
                </p>
              ) : null}
              {going && (
                <>
                  <h2>Your game</h2>
                  <Facts facts={factsOf(going)} />
                </>
              )}
              <h2>Your shelf</h2>
              <p>
                {found(shelf)} of {TOYS.length} toys. It stays, whatever you play.
              </p>
            </section>
            <section className="paper slip">
              <h2>{going ? "Settings for a new game" : "Settings"}</h2>
              <Settings
                choice={choice}
                onChange={(next) => {
                  writeChoice(next);
                  setChoice(next);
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
              <button type="button" className="btn" onClick={start}>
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
        </>
      )}
    </div>
  );
}
