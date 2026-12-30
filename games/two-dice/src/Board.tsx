"use client";
import { GameOver, type GameProps, soundStore, useFeedbackSource, useSound } from "@games/react";
import { type Engine, loadEngine } from "@games/tumble";
import {
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Chooser } from "./Chooser";
import { Crew, Standing } from "./Crew";
import { betChips, onChips } from "./chips";
import { type Action, type Config, type Shout, total, type View } from "./game";
import { Hint, useKnows } from "./Hint";
import { Menu } from "./Menu";
import { boxField, FIRST, growsBy, isOpen, SEVEN, smallest, unitOf } from "./odds";
import { createPlay, type Hud, type Play, type Sent } from "./play";
import { lineOf, shoutOf, toldOf } from "./tells";
import "./two-dice.css";
import { chipsAt, useBets } from "./useBets";
import {
  aOf,
  chanceOf,
  dollars,
  endText,
  farText,
  fieldName,
  lettersFor,
  namesAt,
  scoreText,
  short,
  whoText,
  winsText,
} from "./words";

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

/** The table with its dice, made again for another seat. */
function usePlay(own: number, view: View) {
  const box = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(view);
  latest.current = view;
  const seats = view.chairs.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another table is another picture
  useEffect(() => {
    let [made, gone]: [Play | null, boolean] = [null, false];
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    const begin = (engine: Engine) => {
      if (gone || !box.current) return;
      box.current.append(canvas);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      made = createPlay(canvas, engine, { own, calm });
      made.sound.on = soundStore.get();
      made.see(latest.current);
      setPlay(made);
    };
    loadEngine()
      .then(begin)
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      made?.dispose();
      canvas.remove();
      setPlay(null);
    };
  }, [own, seats]);
  return { box, play, failed };
}

export function Board(props: GameProps<Action, View, Config>) {
  const { me, players, isOwner, act, backToLobby, serverNow, leave } = props;
  const own = props.view.chairs.findIndex((c) => c.player !== null && c.player === me);
  const does = useCallback(
    (action: Action) =>
      act(action).then(
        () => true,
        () => false,
      ),
    [act],
  );
  const mine = useBets(props.view, own, does);
  const tapsKey = mine.taps.join();
  // Your own chips lie there before the table has heard of them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tapsKey` is all there is in `mine.bets`
  const view = useMemo((): View => {
    if (props.view.phase !== "bet" || own < 0) return props.view;
    return { ...props.view, bets: props.view.bets.map((b, s) => (s === own ? mine.bets : b)) };
  }, [props.view, own, tapsKey]);

  const root = useRef<HTMLDivElement>(null);
  const { box, play, failed } = usePlay(own, view);
  useEffect(() => play?.see(view), [play, view]);
  const hud: Hud | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  const [sound] = useSound();
  useEffect(() => {
    if (play) play.sound.on = sound;
  }, [play, sound]);

  // The cloth fits between the bars, whatever the screen and however high they are.
  const [width, setWidth] = useState(360);
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const place = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth === 0 || clientHeight === 0) return;
      const high = (name: string) => el.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
      play.resize(clientWidth, clientHeight, { top: high(".td-top"), bottom: high(".td-bar") });
      setWidth(clientWidth);
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".td-top"), el.querySelector(".td-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  const names = namesAt(view, (id) => players.find((p) => p.id === id)?.name);
  const letters = lettersFor(names);
  /** What the page may show: while dice fly it is how it was before them. */
  const seen = hud?.view ?? view;
  const { config, phase, thrower, point } = seen;
  const still = hud !== null && !hud.flies;
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    // Not what is still in the air.
    state: () => ({
      ...{ mode: config.mode, phase: seen.phase, throws: seen.sums.reduce((a, b) => a + b, 0) },
      ...{ players: seen.chairs.length, money: seen.money[own] ?? 0 },
    }),
  });

  const { knows, learn } = useKnows();
  const yours = still && phase === "throw" && thrower === own;
  const bets = still && phase === "bet" && own >= 0;
  const asked =
    still &&
    phase === "choose" &&
    (config.mode === "jump" ? seen.on[own] && !seen.ready[own] : thrower === own);
  const left = useCountdown(yours || bets || asked ? seen.deadline : null, serverNow);

  const sends = (sent: Sent | null) => {
    if (!sent) return;
    learn("throw");
    void does({ type: "throw", ...sent }).then((good) => good || play?.refused());
  };
  const all = chipsAt(config.each);
  const [chosen, setChosen] = useState<number | null>(null);
  const chip = chosen ?? smallest(config.each);
  // Another room can have other chips.
  const held = chip > config.each || all.includes(chip) ? chip : smallest(config.each);
  const put = (field: number): boolean => {
    play?.sound.tap();
    const good = bets && mine.put(field, held);
    if (good) learn(field === SEVEN ? "seven" : field === FIRST ? "first" : "box");
    return good;
  };

  const eyes = still && (phase === "told" || phase === "roll") ? hud.eyes : null;
  const sum = eyes ? eyes[0] + eyes[1] : null;
  const after = (thrower + 1) % seen.chairs.length;
  const told =
    sum === null ? null : toldOf(seen, sum, own, after === own ? "you" : (names[after] ?? "?"));

  const has = seen.money[own] ?? 0;
  const line = (() => {
    if (own < 0) return "You are watching";
    if (!still) return farText(seen);
    if (bets && mine.ready) {
      const waits = seen.chairs.flatMap((c, s) =>
        c.player && s !== own && !seen.ready[s] && !seen.away[s] ? [names[s] as string] : [],
      );
      if (waits.length > 0) return `Waiting for ${whoText(waits)}`;
    }
    return lineOf(seen, own, names);
  })();
  const at = (field: number) => {
    const { left = 0, top = 0, width: w = 0, height: h = 0 } = hud?.cells[field] ?? {};
    return { x: left + w / 2, y: top + h / 2, half: h / 2 };
  };

  return (
    <div className="td" ref={root} data-phase={phase}>
      <div className="td-table" ref={box} />
      {play && <Marks {...{ play, view: seen, own, letters }} />}
      {hud && bets && <Fields hud={hud} view={seen} own={own} names={names} onPut={put} />}
      {play && yours && <Hand play={play} onSent={sends} />}
      <header className="td-top">
        <div className="td-head">
          <Menu
            {...{ view: seen, names, letters, own }}
            onStop={(stop) => void does({ type: "stop", stop })}
            onLeave={leave}
          />
          <div className="td-plate" data-mind={yours || undefined}>
            <b>
              {own < 0
                ? "Two Dice"
                : `${scoreText(config.mode, has)}${config.mode === "board" ? "" : " won"}`}
              {left !== null && <time data-late={left <= 5 || undefined}>{`${left} s`}</time>}
            </b>
            <span role="status">{line}</span>
          </div>
          {/* Here is the button of the chat. */}
          <span className="td-round" aria-hidden="true" />
        </div>
        <Crew view={seen} names={names} letters={letters} own={own} />
      </header>
      {sum !== null && told && (
        <div className="td-number" data-mood={told.mood} key={seen.sums.reduce((a, b) => a + b, 0)}>
          <b>{sum}</b>
          <span role="status">{told.text}</span>
        </div>
      )}

      {yours && !knows("throw") && hud && (
        <Hint at={hud.dice} gap={52} width={width}>
          <p>
            <b>Hold the dice,</b> shake them, and swipe up.
          </p>
        </Hint>
      )}
      {bets && point !== null && !knows("first") && (
        <Hint at={at(FIRST)} gap={at(FIRST).half + 4} width={width}>
          <p>
            <b>{`Tap here if ${aOf(point)} comes before a 7.`}</b>{" "}
            {`That happens ${Math.round(chanceOf(FIRST, point))} times in 100.`}
          </p>
        </Hint>
      )}
      {bets && point !== null && knows("first") && !knows("seven") && mine.left > 0 && (
        <Hint
          {...{ at: at(SEVEN), gap: at(SEVEN).half + 4, width, below: true }}
          onOk={() => learn("seven")}
        >
          <p>
            <b>Or here, if you believe in the 7.</b>{" "}
            {`It comes first ${Math.round(chanceOf(SEVEN, point))} times in 100, so it pays less.`}
          </p>
        </Hint>
      )}
      {bets && point !== null && knows("seven") && !knows("box") && mine.left > 0 && (
        <Hint
          {...{ at: at(boxField(point === 8 ? 6 : 8)), width, below: true }}
          gap={at(boxField(8)).half + 4}
          onOk={() => learn("box")}
        >
          <p>
            <b>A box pays every time</b> that its number comes, until the 7.
          </p>
        </Hint>
      )}

      <Bar hidden={own < 0 || seen.phase === "over"}>
        {bets ? (
          <div className="td-bets">
            <Chooser
              chip={held}
              all={all}
              disabled={mine.left <= 0}
              onPick={(one) => {
                play?.sound.tap();
                setChosen(one);
              }}
            />
            <button
              type="button"
              className="btn"
              disabled={mine.taps.length === 0}
              onClick={mine.back}
            >
              Take back
            </button>
            <button
              type="button"
              className="btn"
              disabled={(seen.before[own] ?? []).length === 0}
              onClick={mine.again}
            >
              Same again
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={mine.ready}
              onClick={() => {
                play?.sound.tap();
                mine.go();
              }}
            >
              {!mine.ready && mine.taps.length === 0 ? "Only look" : "Ready"}
              <small>{`${dollars(mine.left)} left`}</small>
            </button>
          </div>
        ) : yours ? (
          <button
            type="button"
            className="btn primary block"
            onClick={() => {
              play?.sound.tap();
              void play?.throwNow().then(sends);
            }}
          >
            Throw
            <small>or swipe the dice up yourself</small>
          </button>
        ) : (
          <Asks
            {...{ view: seen, own, still }}
            name={names[thrower] ?? "?"}
            onAct={(action) => {
              play?.sound.tap();
              void does(action);
            }}
            onShout={(shout) => {
              play?.sound.tap();
              play?.sound.knock();
              void does({ type: "shout", shout });
            }}
          />
        )}
      </Bar>

      {seen.phase === "over" && still && (
        <div className="td-over">
          <GameOver headline={endText(seen, own, names)} {...{ players, isOwner, backToLobby }}>
            <Standing view={seen} names={names} letters={letters} own={own} />
          </GameOver>
        </div>
      )}
      {failed && (
        <div className="paper slip td-over" role="alert">
          <h2>The dice did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

const Bar = ({ hidden, children }: { hidden: boolean; children: ReactNode }) => (
  <div className="td-bar" hidden={hidden}>
    {children}
  </div>
);

/** What you can do when the dice are not yours: jump off, decide, or shout. */
function Asks({
  view,
  own,
  still,
  name,
  onAct,
  onShout,
}: {
  view: View;
  own: number;
  still: boolean;
  name: string;
  onAct(action: Action): void;
  onShout(shout: Shout): void;
}) {
  const { phase, config, thrown: n, on, pots, ready, thrower, lit, shouts } = view;
  if (still && phase === "choose" && config.mode === "jump" && on[own]) {
    const pot = pots[own] ?? 0;
    const chosen = ready[own] ? view.choices[own] : null;
    return (
      <div className="td-two">
        <button
          type="button"
          className="btn"
          aria-pressed={chosen === "jump"}
          onClick={() => onAct({ type: "choose", n, choice: "jump" })}
        >
          Jump off
          <small>{`with ${dollars(pot)}`}</small>
        </button>
        <button
          type="button"
          className="btn primary"
          aria-pressed={chosen === "stay"}
          onClick={() => onAct({ type: "choose", n, choice: "stay" })}
        >
          Stay on
          <small>{`5 of 6: ${dollars(pot * growsBy(6))} or more`}</small>
        </button>
      </div>
    );
  }
  if (still && phase === "choose" && config.mode === "board") {
    const mine = thrower === own;
    const safe = `${lit.length} safe, pass the dice`;
    const said = shouts[own];
    return (
      <div className="td-two">
        <button
          type="button"
          className="btn"
          aria-pressed={!mine && said === "lock"}
          onClick={() => (mine ? onAct({ type: "turn", n, choice: "lock" }) : onShout("lock"))}
        >
          {mine ? "Lock it" : "“Lock it!”"}
          <small>{mine ? safe : `${name} hears you`}</small>
        </button>
        <button
          type="button"
          className={mine ? "btn primary" : "btn"}
          aria-pressed={!mine && said === "on"}
          onClick={() => (mine ? onAct({ type: "turn", n, choice: "on" }) : onShout("on"))}
        >
          {mine ? "Once more" : "“Once more!”"}
          <small>1 of 6: it goes out</small>
        </button>
      </div>
    );
  }
  // While dice fly there is nothing to do but look.
  if (!still || phase !== "throw" || thrower === own) return null;
  return (
    <button
      type="button"
      className="btn block td-shout"
      disabled={shouts[own] !== null}
      onClick={() => onShout("cheer")}
    >
      {`Shout “${shoutOf(view, own)}”`}
    </button>
  );
}

/** The whole table is your hand when the dice are yours: hold, shake, and swipe. */
function Hand({ play, onSent }: { play: Play; onSent(sent: Sent | null): void }) {
  const holds = useRef(false);
  const place = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top } = e.currentTarget.getBoundingClientRect();
    return [e.clientX - left, e.clientY - top] as const;
  };
  const opens = (e: PointerEvent<HTMLDivElement>) => {
    if (!holds.current) return;
    holds.current = false;
    onSent(play.letGo(e.timeStamp));
  };
  return (
    <div
      className="td-dice"
      onPointerDown={(e) => {
        play.sound.tap();
        const [x, y] = place(e);
        if (!play.take(x, y)) return;
        holds.current = true;
        // The finger may leave the table while it swipes.
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!holds.current) return;
        const [x, y] = place(e);
        play.move(x, y, e.timeStamp);
      }}
      onPointerUp={opens}
      onPointerCancel={opens}
    />
  );
}

/** Real buttons over the fields of the cloth, so a finger, a keyboard and a screen reader can all use them. */
function Fields({
  hud,
  view,
  own,
  names,
  onPut,
}: {
  hud: Hud;
  view: View;
  own: number;
  names: readonly string[];
  onPut(field: number): boolean;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  const put = useRef(onPut);
  put.current = onPut;
  const press = (field: number) => {
    stop();
    const more = () => {
      if (put.current(field)) timer.current = setTimeout(more, MORE);
    };
    if (put.current(field)) timer.current = setTimeout(more, HOLDS);
  };
  const point = view.point ?? 6;
  return (
    <fieldset className="td-fields" aria-label="The table" onPointerLeave={stop}>
      {hud.cells.map(({ left, top, width, height }, field) => {
        const much = (view.bets[own] ?? []).find(([f]) => f === field)?.[1] ?? 0;
        const others = view.bets.flatMap((bets, s) =>
          s !== own && total(bets.filter(([f]) => f === field)) > 0 ? [names[s] as string] : [],
        );
        const open = isOpen(field, point);
        const says = [
          fieldName(field, point),
          winsText(field, point, unitOf(field, point, smallest(view.config.each))),
          ...(much > 0 ? [`${dollars(much)} of yours`] : []),
          ...(others.length > 0 ? [`chips of ${whoText(others)}`] : []),
        ].join(", ");
        return (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a field is its number
            key={field}
            type="button"
            aria-label={open ? says : `Box ${point}: this is the number`}
            disabled={!open}
            style={{ left, top, width, height }}
            onPointerDown={() => press(field)}
            onPointerUp={stop}
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()}
            // From a keyboard. A finger was heard already.
            onClick={(e) => e.detail === 0 && put.current(field)}
          />
        );
      })}
    </fieldset>
  );
}

/** What stands on the chips: how much yours are worth, and who the others are that are still on. */
function Marks({
  play,
  view,
  own,
  letters,
}: {
  play: Play;
  view: View;
  own: number;
  letters: readonly string[];
}) {
  const { config, bets, on, pots } = view;
  const all =
    config.mode === "number"
      ? betChips(bets, own)
          .filter(({ seat }) => seat === own)
          .map((chip, k) => ({ ...chip, text: `$${short(bets[own]?.[k]?.[1] ?? 0)}` }))
      : config.mode === "jump"
        ? onChips(on, pots, own).map((chip) => ({
            ...chip,
            text: chip.seat === own ? `$${short(pots[own] ?? 0)}` : (letters[chip.seat] ?? "?"),
          }))
        : [];
  return (
    // The buttons and the row of friends say all this too.
    <div className="td-marks" aria-hidden="true" ref={(el) => play.marks(el)}>
      {all.map(({ id, seat, spot, text }) => (
        <i
          key={id}
          data-x={spot.x}
          data-z={spot.z}
          data-own={seat === own || undefined}
          // `play` puts it in its place with the next picture.
          style={{ opacity: 0 }}
        >
          <b>{text}</b>
        </i>
      ))}
    </div>
  );
}
