"use client";
import { COLOURS, everybody } from "@games/race";
import { GameOver, type GameProps, soundStore, useFeedbackSource, useSound } from "@games/react";
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { LAST, moneyIn } from "./config";
import {
  type Action,
  type Config,
  HOPELESS,
  standing,
  togetherIn,
  type View,
  waitedFor,
  wonBy,
  worthOf,
} from "./game";
import { colourOf, inkOn } from "./look";
import { Menu } from "./Menu";
import { createPlay, type Hud, type Play } from "./play";
import "./tin-crooks.css";
import { useMine } from "./useMine";
import { aboutCrook, crook, dollars, endText, namesAt, percent, short, whoText } from "./words";

const NOTHING = () => () => {};
/** So many turns fit in the bar of a spring: a few more than any spring can take. */
const FULL = 23;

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
  const { view, me, players, isOwner, act, backToLobby, serverNow, leave } = props;
  const seat = view.chairs.findIndex((c) => c.player !== null && c.player === me);
  const names = namesAt(view, (id) => players.find((p) => p.id === id)?.name);

  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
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
  const mine = useMine(view, seat, does);
  const latest = useRef({ view, names, serverNow, does });
  latest.current = { view, names, serverNow, does };

  useEffect(() => {
    const box = track.current;
    if (!box) return;
    let made: Play | null = null;
    try {
      made = createPlay(box, {
        seat,
        calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
        serverNow: () => latest.current.serverNow(),
        names: () => latest.current.names,
        send: (action) => latest.current.does(action),
      });
      made.sound.on = soundStore.get();
      made.see(latest.current.view);
      setPlay(made);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    return () => {
      made?.dispose();
      setPlay(null);
    };
  }, [seat]);

  useEffect(() => play?.see(view), [play, view]);
  // Who you chose is on the track before the room has heard of it.
  const choosing = view.phase === "bet";
  useEffect(() => {
    if (choosing) play?.mine(mine.who, mine.all, mine.broke);
  }, [play, choosing, mine.who, mine.all, mine.broke]);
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
    // Not who will win, and not who the others bet on: somebody could read it here.
    state: () => ({
      ...{ round: hud?.view.round ?? 0, stage: hud?.stage ?? "", tick: hud?.tick ?? 0 },
      ...{ mode: view.config.mode, ends: view.config.ends, long: view.config.long },
      ...{ players: view.chairs.length, money: hud?.view.money[seat] ?? 0 },
    }),
  });

  // The track fits between the bars, whatever the screen and however high they are.
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const place = () => {
      const { clientWidth: width, clientHeight: height } = el;
      if (width === 0 || height === 0) return;
      const high = (name: string) => el.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
      play.resize(width, height, { top: high(".tc-top") + 20, bottom: high(".tc-bar") });
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".tc-top"), el.querySelector(".tc-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  const seen = hud?.view ?? view;
  const stage = hud?.stage ?? "bet";
  const { config, round } = seen;
  const bets = stage === "bet" && seen.phase === "bet";
  const runs = stage === "race";
  const open = seat >= 0 && !failed;
  const ticket = seat >= 0 ? (seen.tickets[seat] ?? null) : null;
  const left = useCountdown(bets ? seen.deadline : null, serverNow);
  const chances = hud?.chances ?? [];
  const counts = stage === "home";
  // What a race brings only counts once you have seen it.
  const money = seen.money.map((has, s) =>
    counts || seen.phase === "bet" || seen.phase === "race" ? has : has - (seen.gains[s] ?? 0),
  );
  const own = money[seat] ?? 0;
  const who = bets ? mine.who : (ticket?.who ?? null);
  /** Where you tapped to jump to: it waits for the next tick. */
  const [jumping, setJumping] = useState<{ round: number; to: number | null } | null>(null);
  const waitsFor = waitedFor(seen).flatMap((s) =>
    s !== seat && !seen.ready[s] ? [names[s] as string] : [],
  );
  const tricks = seen.tricks[seat] ?? 0;

  const jump = (to: number | null) => {
    if (!play || !ticket || ticket.who === to || hud?.first !== null) return;
    if (to !== null && (chances[to] ?? 0) < HOPELESS) return;
    setJumping({ round, to });
    void does({ type: "jump", round, at: play.now(), who: to }).then(() => {
      setJumping(null);
      // The room has the last word: in the meantime that one may have lost every chance.
      const now = latest.current.view.tickets[seat];
      if (to !== null && now?.who !== to) play.say(`Too late for ${crook(to)}`, 3);
    });
  };
  const tap = (lane: number) => {
    play?.sound.tap();
    if (!open || !play) return;
    if (bets) {
      if (mine.who !== lane) play.hit("gate", lane, 0.35, 1.6);
      mine.pick(lane);
    } else if (runs && config.mode === "jump") jump(lane);
    else if (runs && config.mode === "tricks" && tricks > 0 && hud?.first === null) {
      void does({ type: "trick", round, at: play.now(), who: lane });
    }
  };
  const wind = () => {
    play?.sound.tap();
    if (!play || who === null) return;
    if (runs) {
      if (hud?.first === null && (hud.poses[who]?.down ?? 1) < 0.5)
        play.turn(hud.spring?.strain ?? 0);
    } else if (mine.wind()) {
      play.turn(hud?.spring?.strain ?? 0);
      if (hud?.spring?.strain === 1) {
        play.hit("twang", who, 0.9);
        play.say("Too tight! You leave late", 4);
      }
    }
  };

  /** The second line of the plate: how far the evening is, or who waits for whom. */
  const line = (() => {
    const last = moneyIn(config, round) > config.each;
    const name = last
      ? `Last race: ${LAST} times the money`
      : config.ends === "races" || config.ends === "together"
        ? `Race ${round} of ${config.races}`
        : `Race ${round}`;
    if (!open) return "You are watching";
    const time = left === null ? "" : `, ${left} s`;
    if (bets && mine.ready && waitsFor.length > 0) return `Waiting for ${whoText(waitsFor)}${time}`;
    if (bets && left !== null && !mine.ready) return `The others wait for you${time}`;
    if (config.ends === "goal") return `${name}, first to ${dollars(config.goal)}`;
    if (config.ends === "together" && !last) {
      const { has, needs } = togetherIn({ ...seen, money });
      return `Race ${round}/${config.races}, together ${dollars(has)} of ${dollars(needs)}`;
    }
    const place = standing(money).findIndex((s) => money[s] === own) + 1;
    return money.length > 1 && own > 0 && !last ? `${name}, place ${place}` : name;
  })();

  return (
    <div className="tc" ref={root} data-stage={stage}>
      {/* Only for a finger: the buttons under it do the same, for a keyboard too. */}
      <div
        className="tc-track"
        ref={track}
        onPointerDown={(e) => {
          if (!play || (!bets && !runs)) return;
          const box = e.currentTarget.getBoundingClientRect();
          tap(play.laneUnder(e.clientX - box.left, e.clientY - box.top));
        }}
      />
      <header className="tc-top">
        <Menu view={seen} money={money} names={names} seat={seat} onLeave={leave} />
        <div className="tc-plate">
          <b>{open ? dollars(own) : "Tin Crooks"}</b>
          <span role="status">{line}</span>
        </div>
        {/* Here is the button of the chat. */}
        <span className="tc-round" aria-hidden="true" />
      </header>
      {hud && <Way hud={hud} who={who} />}
      {hud?.said && stage !== "home" && (
        <p key={hud.said.id} className="tc-said" role="status">
          {hud.said.text}
        </p>
      )}
      {open && (
        <div className="tc-bar" data-tight={(hud?.spring?.strain ?? 0) > 0 || undefined}>
          {stage === "home" ? (
            <Brought view={seen} names={names} seat={seat} />
          ) : (
            <>
              <Info
                view={seen}
                hud={hud}
                who={who}
                bets={bets}
                broke={mine.broke}
                onlyRace={runs}
                tricks={tricks}
                ticket={ticket}
              />
              <fieldset className="tc-tiles" aria-label="The six crooks">
                {everybody.map((lane) => (
                  <Tile
                    key={lane}
                    lane={lane}
                    chosen={who === lane}
                    waits={jumping?.round === round && jumping.to === lane}
                    caught={(runs && hud?.poses[lane]?.caught) || false}
                    chance={config.mode === "key" ? null : (chances[lane] ?? null)}
                    pays={
                      config.mode === "key" || (runs && config.mode === "tricks")
                        ? null
                        : bets
                          ? moneyIn(config, round) / (chances[lane] || 1)
                          : ticket && worthOf(ticket, chances) / (chances[lane] || 1)
                    }
                    others={seen.tickets.flatMap((t, s) =>
                      s !== seat &&
                      t !== null &&
                      t.who === lane &&
                      (config.mode !== "key" || !bets || seen.chairs[s]?.player)
                        ? [s]
                        : [],
                    )}
                    names={names}
                    crowd={config.mode !== "tricks" && seen.chairs.length > 1}
                    onTap={() => tap(lane)}
                  />
                ))}
              </fieldset>
            </>
          )}
          <div className="tc-keys">
            {stage === "home" ? (
              seen.phase !== "over" && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={seen.ready[seat] || seen.phase !== "home"}
                  onClick={() => {
                    play?.sound.tap();
                    void does({ type: "next", round });
                  }}
                >
                  {seen.ready[seat]
                    ? `Waiting for ${whoText(waitsFor)}`
                    : wonBy(seen)
                      ? "Who won?"
                      : "Next race"}
                </button>
              )
            ) : (
              <>
                {config.mode === "key" && (
                  <button
                    type="button"
                    className={runs || !mine.broke ? "btn primary" : "btn"}
                    disabled={who === null || (bets && mine.broke) || (runs && hud?.first !== null)}
                    // As soon as a finger is there: every tap is a turn.
                    onPointerDown={wind}
                    onClick={(e) => e.detail === 0 && wind()}
                  >
                    Wind
                  </button>
                )}
                {bets && (
                  <button
                    type="button"
                    className={config.mode === "key" && !mine.broke ? "btn" : "btn primary"}
                    disabled={mine.who === null || mine.ready}
                    onClick={() => {
                      play?.sound.tap();
                      mine.go();
                    }}
                  >
                    {mine.ready ? "Ready" : config.mode === "key" ? "Start" : "Go"}
                  </button>
                )}
                {runs && config.mode === "jump" && (
                  <button
                    type="button"
                    className="btn"
                    disabled={!ticket || ticket.who === null || hud?.first !== null}
                    onClick={() => {
                      play?.sound.tap();
                      jump(null);
                    }}
                  >
                    {ticket && ticket.who === null
                      ? "Tap one to get back in"
                      : `Take ${dollars(ticket ? worthOf(ticket, chances) : 0)} now`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {seen.phase === "over" && stage === "home" && (
        <div className="tc-over">
          <GameOver
            headline={endText(wonBy(seen), seen.money, seat, names)}
            players={players}
            isOwner={isOwner}
            backToLobby={backToLobby}
          >
            <Everybody money={seen.money} names={names} seat={seat} />
          </GameOver>
        </div>
      )}
      {failed && (
        <div className="paper slip tc-over" role="alert">
          <h2>The race did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

/** Where everybody is on the way to the car: the picture never shows all of it. */
function Way({ hud, who }: { hud: Hud; who: number | null }) {
  const { poses, cop, stage } = hud;
  const length = Math.max(1, hud.length);
  const at = (cell: number) =>
    ({ "--at": Math.max(0, Math.min(1, cell / length)) }) as CSSProperties;
  return (
    <div className="tc-way" aria-hidden="true" data-still={stage === "bet" || undefined}>
      {hud.traps.map((cell) => (
        <u key={cell} style={at(cell)} />
      ))}
      <span style={at(cop)} data-cop>
        <i />
      </span>
      {everybody.map((lane) => (
        <span key={lane} style={at(poses[lane]?.cell ?? 0)} data-mine={lane === who || undefined}>
          <i style={{ background: COLOURS[lane] }} />
        </span>
      ))}
    </div>
  );
}

/** One line about what you can do now. */
function Info({
  view,
  hud,
  who,
  bets,
  broke,
  onlyRace,
  tricks,
  ticket,
}: {
  view: View;
  hud: Hud | null;
  who: number | null;
  bets: boolean;
  broke: boolean;
  onlyRace: boolean;
  tricks: number;
  ticket: View["tickets"][number];
}): ReactNode {
  const { mode } = view.config;
  const spring = hud?.spring ?? null;
  const bar = mode === "key" && who !== null && spring && (
    <div className="tc-spring">
      <i style={{ transform: `scaleX(${Math.min(1, spring.turns / FULL)})` }} />
      <b>
        {broke && bets
          ? "It broke: you leave late"
          : spring.strain > 0.8
            ? "It is about to break"
            : spring.strain > 0
              ? "It creaks"
              : spring.turns < 3
                ? onlyRace
                  ? "Almost empty: wind it"
                  : "Empty"
                : ""}
      </b>
    </div>
  );
  if (bets) {
    if (who === null) {
      return (
        <p className="tc-info">
          <b>{mode === "key" ? "Which one is yours?" : "Who gets to the car first?"}</b>
          <span>
            {mode === "key"
              ? "You wind it up yourself"
              : `Under it: what ${dollars(moneyIn(view.config, view.round))} brings`}
          </span>
        </p>
      );
    }
    const { habit, more } = aboutCrook(who, view.past[who] ?? []);
    return (
      <>
        <p className="tc-info">
          <b>{habit}</b>
          <span>{more}</span>
        </p>
        {bar}
      </>
    );
  }
  if (mode === "key") {
    return (
      <>
        <p className="tc-info">
          <b>{who === null ? "" : crook(who)}</b>
          <span>It stands still while you wind</span>
        </p>
        {bar}
      </>
    );
  }
  if (mode === "tricks") {
    return (
      <p className="tc-info">
        <b>
          {tricks > 0 ? `${tricks} ${tricks === 1 ? "trick" : "tricks"} left` : "No tricks left"}
        </b>
        <span>{tricks > 0 ? "Yours: an extra turn. Another one: a banana" : "Shout!"}</span>
      </p>
    );
  }
  return (
    <p className="tc-info">
      <b>
        {ticket && ticket.who !== null
          ? `${crook(ticket.who)} brings you ${dollars(ticket.pays)}`
          : `You have ${dollars(ticket?.pays ?? 0)}`}
      </b>
      <span>
        {ticket && ticket.who !== null ? "Tap another one to jump over" : "It is safe with you"}
      </span>
    </p>
  );
}

function Tile({
  lane,
  chosen,
  waits,
  caught,
  chance,
  pays,
  others,
  crowd,
  names,
  onTap,
}: {
  lane: number;
  chosen: boolean;
  waits: boolean;
  caught: boolean;
  chance: number | null;
  pays: number | null;
  others: readonly number[];
  /** Whether you can see who else has this one. */
  crowd: boolean;
  names: readonly string[];
  onTap(): void;
}) {
  const dead = caught || (chance !== null && chance < HOPELESS);
  const says = [
    crook(lane),
    ...(caught ? ["caught"] : chance === null ? [] : [percent(chance)]),
    ...(pays !== null && !dead ? [`brings ${dollars(pays)}`] : []),
    ...(others.length > 0 ? [`also of ${whoText(others.map((s) => names[s] ?? ""))}`] : []),
  ].join(", ");
  return (
    <button
      type="button"
      className="tc-tile"
      style={{ "--c": COLOURS[lane] } as CSSProperties}
      aria-label={says}
      aria-pressed={chosen}
      data-waits={waits || undefined}
      data-caught={caught || undefined}
      // As soon as a finger is there: in a race every moment counts.
      onPointerDown={onTap}
      onClick={(e) => e.detail === 0 && onTap()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="tc-name">{crook(lane)}</span>
      {caught ? <b>✕</b> : chance !== null && <b>{percent(chance)}</b>}
      {pays !== null && !dead && <small>{short(pays)}</small>}
      {/* It is there without anybody too, or the numbers would jump up and down. */}
      {crowd && (
        <span className="tc-who">
          {others.slice(0, others.length > 3 ? 2 : 3).map((s) => (
            <Token key={s} seat={s} name={names[s] ?? "?"} />
          ))}
          {others.length > 3 && <em>+{others.length - 2}</em>}
        </span>
      )}
    </button>
  );
}

function Token({ seat, name }: { seat: number; name: string }) {
  const colour = colourOf(seat);
  return (
    <span className="tc-token" style={{ background: colour, color: inkOn(colour) }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** What the race brought: who got away, the best of the room, and you. */
function Brought({ view, names, seat }: { view: View; names: readonly string[]; seat: number }) {
  const { places, caught, gains, tickets, config } = view;
  const first = places[0] ?? 0;
  const none = caught.length === everybody.length;
  const list = standing(gains).filter((s) => (gains[s] ?? 0) > 0);
  const best = list.slice(0, 4);
  if (!best.includes(seat)) best.push(seat);
  const had = (s: number) => {
    const ticket = tickets[s];
    if (!ticket) return "";
    if (ticket.who === null) return "took the money";
    const jumps = config.mode === "jump" && ticket.jumps > 0 ? "jumped to " : "";
    const cop = caught.includes(ticket.who) ? ", caught" : "";
    return `${jumps}${crook(ticket.who)}${cop}`;
  };
  return (
    <>
      <h2 className="tc-first">{none ? "The cop has them all" : `${crook(first)} gets away!`}</h2>
      <ol className="tc-gains" aria-label="What this race brought">
        {best.map((s) => (
          <li key={s} data-you={s === seat || undefined}>
            <Token seat={s} name={names[s] ?? "?"} />
            <span>
              {s === seat ? "You" : names[s]}
              <small>{had(s)}</small>
            </span>
            <b>{(gains[s] ?? 0) > 0 ? `+${dollars(gains[s] ?? 0)}` : "$0"}</b>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Everybody, the best first. */
export function Everybody({
  money,
  names,
  seat,
}: {
  money: readonly number[];
  names: readonly string[];
  seat: number;
}) {
  return (
    <ol className="tc-standing">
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
