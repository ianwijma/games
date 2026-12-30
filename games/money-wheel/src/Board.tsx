"use client";
import { GameOver, type GameProps, useFeedbackSource } from "@games/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bar } from "./Bar";
import { KINDS, knownAfter, PIECES } from "./build";
import { type Action, type Config, evenings, type View } from "./game";
import { bestEvenings, didEvenings } from "./kept";
import { Lesson } from "./Lesson";
import { Menu } from "./Menu";
import "./money-wheel.css";
import { Everybody } from "./Parts";
import { redsOf } from "./stay";
import { Toast } from "./Toast";
import { mayTake, useWheel } from "./useWheel";
import { dollars, endText, MODE_NAMES, namesAt } from "./words";

/** Seconds until this moment, or null. */
function useCountdown(deadline: number | null, serverNow: () => number): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return setLeft(null);
    const look = () => setLeft(Math.max(0, Math.ceil((deadline - serverNow()) / 1000)));
    look();
    const timer = setInterval(look, 250);
    return () => clearInterval(timer);
  }, [deadline, serverNow]);
  return deadline === null ? null : left;
}

/** The clock that says how long friends wait. What only gives a moment to look has none. */
function clockOf({ stay, hand, phase, deadline, chairs }: View): number | null {
  if (phase === "choose" || (phase === "swing" && hand)) return deadline;
  const guest = stay ? chairs[stay.who]?.guest !== null : true;
  return phase === "swing" && !guest ? deadline : null;
}

export function Board(props: GameProps<Action, View, Config>) {
  const { view, me, players, isOwner, act, backToLobby, serverNow, leave } = props;
  const seat = view.chairs.findIndex((c) => c.player !== null && c.player === me);
  const names = namesAt(view, (id) => players.find((p) => p.id === id)?.name);
  /** The tutorial lies over the wheel. Then the wheel itself is not drawn. */
  const [learns, setLearns] = useState(false);
  const does = useCallback(
    (action: Action) =>
      act(action).then(
        () => true,
        () => false,
      ),
    [act],
  );
  const { root, holder, play, hud, failed } = useWheel(view, {
    ...{ seat, names, serverNow, send: does, away: learns },
  });
  const seen = hud?.view ?? view;
  const { config, stay, owns, hand, phase, round, money } = seen;
  const left = useCountdown(clockOf(seen), serverNow);
  const may = mayTake(seen, seat) && !(hud?.turns ?? false);
  useEffect(() => {
    if (play) play.may = may;
  }, [play, may]);

  // What this device has unlocked comes along, before the first swing.
  const mode = config.mode;
  const brings = useRef(true);
  useEffect(() => {
    if (!brings.current || mode !== "build") return;
    // Once, whatever else changes.
    brings.current = false;
    if (bestEvenings() > 0) void does({ type: "bring", evenings: bestEvenings() });
  }, [mode, does]);
  const own = owns?.[seat];
  const did = own ? evenings(own) : 0;
  /** What came free by it: this is only known at the moment itself. */
  const [free, setFree] = useState<string[]>([]);
  useEffect(() => {
    if (!own) return;
    const before = knownAfter(bestEvenings());
    if (!didEvenings(did)) return;
    const fresh = KINDS.filter((k) => knownAfter(did).includes(k) && !before.includes(k));
    setFree((old) => [...old, ...fresh.map((kind) => PIECES[kind].name)]);
  }, [own, did]);

  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    // Not where the wheel is going to stop: somebody could read it here.
    state: () => ({
      ...{ mode: seen.config.mode, phase: seen.phase, round: seen.round, step: seen.step },
      ...{ players: seen.chairs.length, turns: hud?.turns ?? false },
    }),
  });

  const plate = ((): [string, string] => {
    if (seat < 0) return [MODE_NAMES[mode], "You are watching"];
    if (stay) {
      const last = round >= config.rounds;
      const reds = redsOf(stay.wedges);
      return [
        dollars(money[seat] ?? 0),
        `${last ? "Last round: 3 times" : `Round ${round} of ${config.rounds}`}, ${reds} red`,
      ];
    }
    if (own) {
      const { swings } = own.build;
      const line = own.over
        ? `You did ${did}`
        : `${swings} ${swings === 1 ? "swing" : "swings"} left`;
      return [`Evening ${own.build.evening}`, line];
    }
    if (hand) {
      const last = round >= config.throws;
      return [
        dollars(money[seat] ?? 0),
        last ? "Last swing: 3 times" : `Swing ${round} of ${config.throws}`,
      ];
    }
    return [MODE_NAMES.words, "Anybody can swing it"];
  })();

  return (
    <div className="mw" ref={root} data-phase={phase} data-mode={mode}>
      <div className="mw-wheel" ref={holder} data-may={may || undefined} />
      <header className="mw-top">
        <Menu
          view={seen}
          names={names}
          seat={seat}
          onLearn={() => setLearns(true)}
          onLeave={leave}
        />
        <div className="mw-plate">
          <b>{plate[0]}</b>
          <span>{plate[1]}</span>
        </div>
        {/* Here is the button of the chat. */}
        <span className="mw-round" aria-hidden="true" />
      </header>
      {hud && <Toast view={seen} hud={hud} play={play} seat={seat} names={names} />}
      {!failed && phase !== "over" && (
        <Bar view={seen} hud={hud} play={play} seat={seat} names={names} left={left} does={does} />
      )}
      {phase === "over" && (
        <div className="mw-over">
          <GameOver
            headline={
              owns
                ? own
                  ? `You did ${did} ${did === 1 ? "evening" : "evenings"}`
                  : "It is over"
                : endText(money, seat, names)
            }
            players={players}
            isOwner={isOwner}
            backToLobby={backToLobby}
          >
            {owns ? (
              <Far owns={owns} names={names} seat={seat} free={free} />
            ) : (
              <Everybody money={money} names={names} seat={seat} />
            )}
          </GameOver>
        </div>
      )}
      {failed && (
        <div className="paper slip mw-over" role="alert">
          <h2>The wheel did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
      {learns && <Lesson first={mode} onClose={() => setLearns(false)} />}
    </div>
  );
}

/** How far everybody got with their own wheel, and what that brought for the next time. */
function Far({
  owns,
  names,
  seat,
  free,
}: {
  owns: NonNullable<View["owns"]>;
  names: readonly string[];
  seat: number;
  free: readonly string[];
}) {
  const order = [...owns.entries()].sort(([, a], [, b]) => evenings(b) - evenings(a));
  return (
    <>
      {free.length > 0 && (
        <p>
          New for the next time: <b>{free.join(", ")}</b>
        </p>
      )}
      {owns.length === 1 ? (
        <p>The most on this device: {bestEvenings()}</p>
      ) : (
        <ol className="mw-standing">
          {order.map(([s, own]) => (
            <li key={s} data-you={s === seat || undefined}>
              <span>{order.findIndex(([, one]) => evenings(one) === evenings(own)) + 1}</span>
              <span>{s === seat ? "You" : names[s]}</span>
              <b>{evenings(own)}</b>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
