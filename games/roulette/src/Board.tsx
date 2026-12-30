"use client";
import { GameOver, type GameProps, soundStore, useFeedbackSource, useSound } from "@games/react";
import { FIELDS, signOf } from "@games/wheels";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ALL, Chooser } from "./Chooser";
import {
  type Action,
  type Config,
  freeNumbers,
  PLACES,
  roomOf,
  standing,
  total,
  type View,
  waitedFor,
} from "./game";
import { colourOf, inkOn } from "./look";
import { Menu } from "./Menu";
import { chipsAt, costs, LAST, smallest } from "./money";
import { createPlay, type Hud, type Play } from "./play";
import "./roulette.css";
import { useBets } from "./useBets";
import { dollars, endText, lettersFor, namesAt, resultText, short, whoText } from "./words";

const NOTHING = () => () => {};
/** A finger that stays on a field puts down more and more chips: after so long, and then so often. */
const [HOLDS, MORE] = [380, 95] as const;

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
  const { me, players, isOwner, act, backToLobby, serverNow, leave } = props;
  const seat = props.view.chairs.findIndex((c) => c.player !== null && c.player === me);

  const root = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);

  const does = useCallback(
    (action: Action) =>
      act(action).then(
        () => true,
        () => false,
      ),
    [act],
  );
  const mine = useBets(props.view, seat, does);
  const tapsKey = mine.taps.join();
  // Your own chips lie there before the table has heard of them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tapsKey` is all there is in `mine.bets`
  const view = useMemo((): View => {
    if (props.view.phase !== "bet" || seat < 0) return props.view;
    return { ...props.view, bets: props.view.bets.map((b, s) => (s === seat ? mine.bets : b)) };
  }, [props.view, seat, tapsKey]);

  const names = namesAt(view, (id) => players.find((p) => p.id === id)?.name);
  const latest = useRef({ view, names, serverNow, taps: mine.taps });
  latest.current = { view, names, serverNow, taps: mine.taps };
  const seats = view.chairs.length;

  // biome-ignore lint/correctness/useExhaustiveDependencies: another table is another picture
  useEffect(() => {
    const box = table.current;
    if (!box) return;
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    box.append(canvas);
    let made: Play | null = null;
    try {
      made = createPlay(canvas, {
        ...{ own: seat, names: lettersFor(latest.current.names) },
        calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
        least: () => smallest(latest.current.view.config),
        serverNow: () => latest.current.serverNow(),
      });
      made.sound.on = soundStore.get();
      made.see(latest.current.view, latest.current.taps);
      setPlay(made);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    return () => {
      made?.dispose();
      canvas.remove();
      setPlay(null);
    };
  }, [seat, seats]);

  // With every tap there is another `view`.
  useEffect(() => play?.see(view, latest.current.taps), [play, view]);
  const hud: Hud | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  const [sound] = useSound();
  useEffect(() => {
    if (play) play.sound.on = sound;
  }, [play, sound]);
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    // Not what comes out: somebody could read it here before the ball lies still.
    state: () => ({
      ...{ round: hud?.view.round ?? 0, stage: hud?.stage ?? "", number: hud?.number ?? "" },
      ...{ players: seats, mode: view.config.mode, money: hud?.view.money[seat] ?? 0 },
    }),
  });

  // The cloth fits between the bars, whatever the screen and however high they are.
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const place = () => {
      const { clientWidth: width, clientHeight: height } = el;
      if (width === 0 || height === 0) return;
      // Not where they are now: the buttons may be on their way out or in.
      const high = (name: string) => el.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
      const top = high(".ro-top");
      play.resize(width, height, {
        cloth: { top, bottom: high(".ro-bar") },
        // The buttons are away then.
        wheel: { top, bottom: 12 },
      });
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".ro-top"), el.querySelector(".ro-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  const seen = hud?.view ?? view;
  const stage = hud?.stage ?? "table";
  const bets = stage === "table" && seen.phase === "bet";
  const naming = bets && seen.picks.includes(seat);
  const left = useCountdown(bets ? seen.deadline : null, serverNow);
  // What a spin brings only counts once you have seen it.
  const counts = stage === "told" || stage === "pays";
  const money = seen.money.map((has, s) => has + (counts ? (seen.gains[s] ?? 0) : 0));
  const own = money[seat] ?? 0;
  const place = standing(money).findIndex((s) => money[s] === own) + 1;

  const room = seat < 0 ? 0 : roomOf(seen, seat);
  const chips = chipsAt(seen.config, room);
  /** The chip that they chose, or null for the smallest. Who has too little for it holds the biggest that they can pay. */
  const [chosen, setChosen] = useState<number | null>(null);
  const held =
    chosen === ALL ? ALL : Math.max(...chips.filter((c, k) => k === 0 || c <= (chosen ?? 0)));

  /** True: a chip more. A name is only one tap. */
  const tap = (field: number): boolean => {
    play?.sound.tap();
    if (naming) {
      void does({ type: "name", number: field });
      return false;
    }
    return bets && mine.put(field, held);
  };
  const waitsFor = waitedFor(seen).flatMap((s) =>
    s !== seat && !seen.ready[s] ? [names[s] as string] : [],
  );
  /** What you still have in your hand: what lies on the cloth is not there any more. */
  const { config } = seen;
  const down = total(seen.bets[seat] ?? []);
  const purse = own - (bets ? costs(config, down, seen.round, config.spins) : 0);
  /** The second line of the plate: what you can do now, or how far the evening is. */
  const line = (() => {
    const { round } = seen;
    const last = round === config.spins;
    const spin = last ? "The last spin" : `Spin ${round} of ${config.spins}`;
    if (stage === "pays" && hud?.number !== null && hud) return resultText(hud.number);
    if (!bets) return spin;
    if (seat < 0) return "You are watching";
    if (naming) return "Put your name on one";
    if (room === 0)
      return config.names ? "Broke: hope for your number" : "Broke: you can only watch";
    const time = left === null ? "" : `, ${left} s`;
    if (mine.ready && waitsFor.length > 0) return `Waiting for ${whoText(waitsFor)}${time}`;
    if (left !== null && !mine.ready) return `The others wait for you${time}`;
    if (mine.bets.length >= PLACES && mine.left > 0) return `${PLACES} places is the most`;
    if (round === 1 && mine.taps.length === 0) return "Tap, or hold for more";
    if (last && config.mode !== "own") return `Last spin: ${LAST} times the money`;
    return seats > 1 && own > 0 ? `${spin}, place ${place} of ${seats}` : spin;
  })();

  return (
    <div className="ro" ref={root} data-stage={stage}>
      <div className="ro-table" ref={table} />
      {hud && (
        <Fields
          hud={hud}
          view={seen}
          seat={seat}
          names={names}
          open={bets && seat >= 0}
          naming={naming}
          onTap={tap}
        />
      )}
      <header className="ro-top">
        <Menu view={seen} money={money} names={names} seat={seat} onLeave={leave} />
        <div className="ro-plate" data-mind={naming || undefined}>
          {/* With new money every spin this is not what you can bet. */}
          <b>{seat < 0 ? "Roulette" : `${dollars(purse)}${config.mode === "new" ? " won" : ""}`}</b>
          <span role="status">{line}</span>
        </div>
        {/* Here is the button of the chat. */}
        <span className="ro-round" aria-hidden="true" />
      </header>
      <div className="ro-bar" hidden={seat < 0} data-away={!bets || undefined} inert={!bets}>
        <Chooser
          worth={held}
          all={chips}
          disabled={!bets || naming || room === 0}
          onPick={(worth) => {
            play?.sound.tap();
            setChosen(worth);
          }}
        />
        <button
          type="button"
          className="btn"
          disabled={!bets || naming || mine.taps.length === 0}
          onClick={mine.back}
        >
          Take back
        </button>
        <button
          type="button"
          className="btn"
          disabled={!bets || naming || room === 0 || (seen.before[seat] ?? []).length === 0}
          onClick={mine.again}
        >
          Same again
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!bets || naming || mine.ready}
          onClick={() => {
            play?.sound.tap();
            mine.go();
          }}
        >
          {!mine.ready && mine.taps.length === 0 ? "Skip" : "Ready"}
          <small>{`${dollars(mine.left)} left`}</small>
        </button>
      </div>
      {/* Back at the table it would lie over the numbers: there the marker says it, and the plate. */}
      {stage === "told" && hud && hud.number !== null && (
        <div className="ro-number" data-sign={signOf(hud.number)} role="status">
          <b aria-hidden="true">{hud.number}</b>
          <span>{resultText(hud.number)}</span>
        </div>
      )}
      {stage === "pays" && <Gains view={seen} names={names} seat={seat} />}
      {seen.phase === "over" && (
        <div className="ro-over">
          <GameOver
            headline={endText(seen.money, seat, names)}
            players={players}
            isOwner={isOwner}
            backToLobby={backToLobby}
          >
            <Standing money={seen.money} names={names} seat={seat} />
          </GameOver>
        </div>
      )}
      {failed && (
        <div className="paper slip ro-over" role="alert">
          <h2>The table did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

/** Real buttons over the fields of the cloth, so a finger, a keyboard and a screen reader can all use them. */
function Fields({
  hud,
  view,
  seat,
  names,
  open,
  naming,
  onTap,
}: {
  hud: Hud;
  view: View;
  seat: number;
  names: readonly string[];
  open: boolean;
  naming: boolean;
  onTap(field: number): boolean;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  const tap = useRef(onTap);
  tap.current = onTap;
  const press = (field: number) => {
    stop();
    const more = () => {
      if (tap.current(field)) timer.current = setTimeout(more, MORE);
    };
    if (tap.current(field)) timer.current = setTimeout(more, HOLDS);
  };
  const free = naming ? new Set(freeNumbers(view.owners)) : null;
  const shows = hud.stage === "table" || hud.stage === "pays";
  return (
    <fieldset className="ro-fields" hidden={!shows} aria-label="The table" onPointerLeave={stop}>
      {hud.cells.map(({ left, top, width, height, stack }, field) => {
        const much = (view.bets[seat] ?? []).find(([f]) => f === field)?.[1] ?? 0;
        const others = view.bets.flatMap((bets, s) =>
          s !== seat && bets.some(([f]) => f === field) ? [names[s] as string] : [],
        );
        const owner = view.owners[field] ?? null;
        const says = [
          FIELDS[field]?.says,
          ...(much > 0 ? [`${dollars(much)} of yours`] : []),
          ...(others.length > 0 ? [`chips of ${whoText(others)}`] : []),
          ...(owner !== null ? [`the number of ${owner === seat ? "you" : names[owner]}`] : []),
        ].join(", ");
        const won = hud.stage === "pays" && field === hud.number;
        return (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a field is its number
            key={field}
            type="button"
            aria-label={says}
            data-free={free?.has(field) || undefined}
            data-won={won || undefined}
            disabled={!open || (free !== null && !free.has(field))}
            style={{ left, top, width, height }}
            onPointerDown={() => press(field)}
            onPointerUp={stop}
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()}
            // From a keyboard. A finger was heard already.
            onClick={(e) => e.detail === 0 && tap.current(field)}
          >
            {much > 0 && view.phase === "bet" && hud.stage === "table" && (
              <i style={{ left: stack.x - left, top: stack.y - top }}>${short(much)}</i>
            )}
          </button>
        );
      })}
    </fieldset>
  );
}

function Token({ seat, name }: { seat: number; name: string }) {
  const colour = colourOf(seat);
  return (
    <span className="ro-token" style={{ background: colour, color: inkOn(colour) }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** What this spin brought: the best of the table, and you. */
function Gains({ view, names, seat }: { view: View; names: readonly string[]; seat: number }) {
  const order = standing(view.gains).filter((s) => (view.gains[s] ?? 0) > 0);
  const best = order.slice(0, 4);
  if (seat >= 0 && !best.includes(seat)) best.push(seat);
  return (
    <ol className="ro-gains" aria-label="What this spin brought">
      {best.map((s) => (
        <li key={s} data-you={s === seat || undefined}>
          <Token seat={s} name={names[s] ?? "?"} />
          {s === seat ? "You" : names[s]}
          {(view.prizes[s] ?? 0) > 0 && <small>own number</small>}
          <b>{(view.gains[s] ?? 0) > 0 ? `+${dollars(view.gains[s] ?? 0)}` : "$0"}</b>
        </li>
      ))}
      {order.length > best.length && <li className="ro-more">and {order.length - 4} more</li>}
    </ol>
  );
}

/** Everybody, the best first. */
export function Standing({
  money,
  names,
  seat,
}: {
  money: readonly number[];
  names: readonly string[];
  seat: number;
}) {
  return (
    <ol className="ro-standing">
      {standing(money).map((s, k) => (
        <li key={s} data-you={s === seat || undefined}>
          <span>{k + 1}</span>
          <Token seat={s} name={names[s] ?? "?"} />
          {s === seat ? "You" : names[s]}
          <b>{dollars(money[s] ?? 0)}</b>
        </li>
      ))}
    </ol>
  );
}
