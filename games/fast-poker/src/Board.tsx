"use client";
import { type PokerChoice, pokerSeat } from "@games/cards/poker";
import { GameOver, type GameProps, useFeedbackSource } from "@games/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bar } from "./Bar";
import { adds, bookNow, useBook, writeBook } from "./book";
import { useChances } from "./Chances";
import { emptyIn } from "./config";
import { Name, useTable } from "./Felt";
import "./fast-poker.css";
import { foresee, type Tapped } from "./foresee";
import {
  type Action,
  type Config,
  CREWS,
  giftOf,
  isEmpty,
  isRest,
  netOf,
  standing,
  turnOf,
  type View,
} from "./game";
import { Menu } from "./Menu";
import { Sheet } from "./Sheet";
import { Evening } from "./Stats";
import { LIFTS, useSwitch } from "./Switches";
import {
  endText,
  nameOf,
  number,
  seenChips,
  signed,
  toldOf,
  underName,
  wayText,
  whereText,
} from "./words";

/** How long the last hand stays on the table before the end of the evening comes over it, in ms. */
const ADMIRE = 2600;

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

export function Board(props: GameProps<Action, View, Config>) {
  const { me, players, phase, isOwner, act, backToLobby, serverNow, leave } = props;
  const seat = props.view.chairs.findIndex((c) => c.player !== null && c.player === me);
  /** What you tapped and the host has not answered yet: your cup goes down at once. */
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const view = useMemo(() => foresee(props.view, seat, tapped), [props.view, seat, tapped]);
  const { table, chairs, config, stage } = view;
  const slow = useMemo(() => chairs.flatMap((c, k) => (c.guest === null ? [] : [k])), [chairs]);
  const friends = chairs.length - slow.length;
  const lift = useSwitch(LIFTS);
  const { play, hud, failed, root, picture, label } = useTable(table, {
    ...{ own: seat, slow, lift, alone: friends < 2 },
  });
  const name = (k: number) => nameOf(chairs[k], players);
  const often = useChances(table, seat, hud);

  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => ({
      ...{ hand: table.hand, phase: table.phase, step: table.step, stage, win: config.win },
      ...{ chips: view.purses[seat] ?? 0, players: friends, computers: slow.length },
      crew: config.crew,
    }),
  });

  const does = useCallback(
    (action: Action) => {
      play?.sound.tap();
      return act(action).then(
        () => true,
        () => false,
      );
    },
    [act, play],
  );
  const choose = (choice: PokerChoice) => {
    const own = pokerSeat(table, seat);
    if (!hud?.ready || !own?.asked || own.choice !== null) return;
    const turn = turnOf(table);
    setTapped({ choice, turn });
    // Refused: then your cup comes back up.
    void does({ type: "pick", choice, turn }).then((ok) => !ok && setTapped(null));
  };

  const done = hud !== null && !hud.moving && hud.table.told;
  const next = () => {
    if (isRest(view) && (table.hand === 0 || done) && !view.ready[seat]) {
      void does({ type: "next" });
    }
  };
  // On a computer: O, S and D for a choice, and Enter for the next hand.
  const keys = useRef<(key: string) => void>(() => {});
  keys.current = (key) => {
    const choice = ({ o: "out", s: "stay", d: "double" } as const)[key];
    if (choice) choose(choice);
    if (key === "enter") next();
  };
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement | null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (at?.closest("input, textarea, dialog, button, summary")) return;
      keys.current(e.key.toLowerCase());
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const left = useCountdown(view.deadline, serverNow);
  const rests = isRest(view);
  const waitsFor = (k: number) =>
    chairs[k]?.guest === null &&
    !view.away[k] &&
    (rests
      ? !view.ready[k] && (!isEmpty(view, k) || emptyIn(config) === "lend")
      : table.seats[k]?.asked === true && !table.seats[k]?.chose);
  const waited = seat >= 0 && waitsFor(seat);

  const hint = hint_();
  function hint_(): string {
    if (!hud || stage !== "play") return "";
    if (seat < 0) return "You are watching";
    if (hud.moving && !hud.ready) return "";
    if (table.hand === 0) return friends > 1 && view.ready[seat] ? waiting() : wayText(config);
    if (waited && !rests) {
      const who = table.seats.filter((s) => s.doubled).map((s) => name(s.seat));
      if (table.phase === "follow") {
        return `${who.length > 2 ? `${who.length} of them` : who.join(" and ")} doubled. Follow, or go?`;
      }
      if (lift && table.hand === 1 && table.step === 0) return "Hold the table to see your cards";
    }
    if (rests && done && isEmpty(view, seat) && emptyIn(config) === "friend") {
      return "You are empty. A friend can give you some";
    }
    return waited ? "" : waiting();
  }
  function waiting(): string {
    if (rests && table.hand > 0 && !view.ready[seat] && !done) return "";
    const who = chairs.flatMap((_, k) => (k !== seat && waitsFor(k) ? [name(k)] : []));
    if (who.length === 0) return "";
    const text = who.length > 2 ? `${who.length} friends` : who.join(" and ");
    return `Waiting for ${text}${left === null ? "" : `, ${left} s`}`;
  }

  // The end of an evening goes in your book, as soon as you have seen it.
  const last = stage === "over" && (done || table.hand === 0 || seat < 0);
  // First who won the last hand. A page that comes later has nothing to wait for.
  const [over, setOver] = useState(false);
  const came = useRef(stage === "over");
  useEffect(() => {
    if (!last) return setOver(false);
    const timer = setTimeout(() => setOver(true), came.current ? 0 : ADMIRE);
    return () => clearTimeout(timer);
  }, [last]);
  const [opened, setOpened] = useState<string | null>(null);
  const [stats, setStats] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it is over
  useEffect(() => {
    if (!over || seat < 0) return;
    const before = bookNow();
    const after = adds(before, view, seat, players);
    if (after.beaten > before.beaten) setOpened(CREWS[after.beaten]?.name ?? "");
    writeBook(after);
  }, [over, seat]);
  const book = useBook();

  const told = hud?.table.told && !over ? toldOf(view, seat, name) : null;
  const gives = emptyIn(config) === "friend" && giftOf(view.purses[seat] ?? 0) > 0;
  return (
    <div className="fp" ref={root}>
      {picture}
      {hud && (
        <div className="fp-labels">
          {chairs.map((chair, k) => {
            const said = hud.seats[k];
            const much = often?.[k];
            const chance = much === undefined ? undefined : Math.round(much);
            // Your own place only says how often you win, and only while you can see your cards: whoever
            // looks over your shoulder knows what you have by it.
            if (!said || (k === seat && (chance === undefined || !hud.seen))) return null;
            const has = seenChips(view, k, said, done);
            const under =
              chance === undefined ? underName(said, hud.table.board, has) : `${chance}%`;
            if (k === seat) {
              return (
                <Name
                  // biome-ignore lint/suspicious/noArrayIndexKey: the place in the list is their seat
                  key={k}
                  refer={label(`name${k}`)}
                  {...{ name: "You", under, chance, you: true, did: "", crowded: false }}
                />
              );
            }
            const gift = gives && rests && done && chair.guest === null && isEmpty(view, k);
            return (
              <Name
                // biome-ignore lint/suspicious/noArrayIndexKey: the place in the list is their seat
                key={k}
                refer={label(`name${k}`)}
                name={name(k)}
                under={view.away[k] ? "away" : under}
                chance={view.away[k] ? undefined : chance}
                did={view.away[k] ? "out" : said.did}
                owes={view.owes[k] ?? 0}
                crowded={chairs.length > 5}
              >
                {gift && (
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => void does({ type: "give", to: k })}
                  >
                    Give {giftOf(view.purses[seat] ?? 0)}
                  </button>
                )}
              </Name>
            );
          })}
          {hud.table.pot > 0 && (
            <p className="fp-pot" ref={label("pot")}>
              Pot {number(hud.table.pot)}
            </p>
          )}
          {told && (
            <div className="fp-told" data-how={told.how} role="status" ref={label("told")}>
              <div>
                <b>{told.headline}</b>
                {told.why && <span>{told.why}</span>}
              </div>
            </div>
          )}
        </div>
      )}
      <header className="fp-top">
        <Menu view={view} seat={seat} name={name} onLeave={leave} />
        <div className="fp-plate">
          <b>{whereText(view)}</b>
          <span>{number(table.phase === "rest" ? view.next : table.unit)} a step</span>
        </div>
        {/* Here is the button of the chat. */}
        <span className="fp-round" aria-hidden="true" />
      </header>
      {seat >= 0 && hud && (
        <Bar
          view={view}
          hud={hud}
          seat={seat}
          left={waited ? left : null}
          hint={hint}
          isOwner={isOwner}
          onPick={choose}
          onNext={next}
          onShow={() => void does({ type: "show" })}
          onStop={() => void does({ type: "stop" })}
        />
      )}
      {/* Who plays reads it in their own row. */}
      {hint && seat < 0 && <p className="pill fp-hint">{hint}</p>}
      {over && phase === "ended" && !stats && (
        <div className="fp-over">
          <GameOver
            headline={endText(view, seat, name)}
            players={players}
            isOwner={isOwner}
            backToLobby={backToLobby}
          >
            <ol className="fp-standing">
              {standing(view).map((k) => (
                <li key={k} data-you={k === seat || undefined}>
                  <span>{k === seat ? "You" : name(k)}</span>
                  <b>{signed(netOf(view, k))}</b>
                </li>
              ))}
            </ol>
            {opened !== null && (
              <p>
                {opened ? (
                  <>
                    A harder table is open now: <b>{opened}</b>
                  </>
                ) : (
                  <b>You beat every table there is!</b>
                )}
              </p>
            )}
            <button type="button" className="btn block" onClick={() => setStats(true)}>
              All the stats
            </button>
            {book.row > 1 && <p>That is {book.row} evenings in a row!</p>}
          </GameOver>
        </div>
      )}
      {stats && (
        <Sheet title="This evening" onClose={() => setStats(false)} close="Back">
          <Evening view={view} seat={seat} name={name} />
        </Sheet>
      )}
      {failed && (
        <div className="paper slip fp-over" role="alert">
          <h2>The table did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
