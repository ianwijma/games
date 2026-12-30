"use client";
import { type Choice, DEALER, handId, handOf, hasSeen, isBust, seatOf } from "@games/cards";
import {
  CardBack,
  GameOver,
  type GameProps,
  soundStore,
  useFeedbackSource,
  useSound,
} from "@games/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bar } from "./Bar";
import "./blackjack.css";
import { foresee } from "./foresee";
import {
  type Action,
  bankOf,
  type Config,
  DEALERS,
  dealerOf,
  giftOf,
  isEmpty,
  mostOf,
  type View,
} from "./game";
import { Menu } from "./Menu";
import { createPlay, type Hud, type Play } from "./play";
import { svgPaint } from "./svg-paint";
import { endText, number, sumText, toldOf } from "./words";

const NOTHING = () => () => {};

/** The screen stands up: then half a circle does not fit, and you see the middle of it from close by. */
const STANDS = "(max-aspect-ratio: 1/1)";
function useTall(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = matchMedia(STANDS);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => matchMedia(STANDS).matches,
    () => true,
  );
}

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

/**
 * The chips that you put down and that the table does not show yet. They go at once, and stay until the
 * host has answered everything and its table has them too. Refused: then they come back.
 */
function useStake({ table }: View, seat: number) {
  const [stake, setStake] = useState<{ much: number; round: number } | null>(null);
  const [asked, setAsked] = useState(0);
  const last = useRef(0);
  const lies = table.phase === "bet" ? seatOf(table, seat)?.bet : undefined;
  // Once the cards are dealt it is another round, and all of this is over.
  const counts = stake !== null && stake.round === table.round;
  const done = stake !== null && (!counts || (asked === 0 && lies === stake.much));
  useEffect(() => {
    if (done) setStake(null);
  }, [done]);
  const put = (much: number, answer: Promise<boolean>) => {
    const own = ++last.current;
    setStake({ much, round: table.round });
    setAsked((n) => n + 1);
    void answer.then((ok) => {
      setAsked((n) => n - 1);
      if (!ok && own === last.current) setStake(null);
    });
  };
  return { stake: counts ? stake.much : null, put };
}

export function Board(props: GameProps<Action, View, Config>) {
  const { me, players, phase, isOwner, act, backToLobby, serverNow, leave } = props;
  const seat = props.view.players.indexOf(me ?? "");
  const { stake, put } = useStake(props.view, seat);
  const view = useMemo(() => foresee(props.view, seat, stake), [props.view, seat, stake]);

  const root = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(view);
  latest.current = view;
  const seats = view.players.length;
  const tall = useTall();

  useEffect(() => {
    const box = table.current;
    const card = back.current?.querySelector("svg");
    if (!box || !card) return;
    let gone = false;
    let made: Play | null = null;
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    box.append(canvas);
    void svgPaint(card, 63, 88)
      .then((cardBack) => {
        if (gone) return;
        made = createPlay(canvas, {
          ...{ cardBack, own: seat, seats: Array.from({ length: seats }, (_, k) => k) },
          calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
          ...{ tall, view: latest.current },
        });
        made.sound.on = soundStore.get();
        made.see(latest.current, true);
        setPlay(made);
      })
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
  }, [seat, seats, tall]);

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

  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    state: () => ({
      ...{ dealer: dealerOf(view).name, bank: view.tray, round: view.rounds, stage: view.stage },
      ...{ phase: view.table.phase, chips: view.purses[seat] ?? 0, players: seats },
    }),
  });

  // The table fits between the bars, whatever the screen and however high they are.
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const place = () => {
      const { width, height, top, bottom } = el.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const edge = (name: string) => el.querySelector(name)?.getBoundingClientRect();
      play.resize(width, height, {
        top: (edge(".bj-top")?.bottom ?? top) - top,
        bottom: bottom - (edge(".bj-bar")?.top ?? bottom),
      });
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".bj-top"), el.querySelector(".bj-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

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
  const lay = (much: number, type: "stake" | "deal" = "stake") => put(much, does({ type, much }));
  // A choice is on its way: a second tap may not become a second card.
  const [busy, setBusy] = useState(false);
  const choose = (choice: Choice) => {
    if (busy) return;
    setBusy(true);
    void does({ type: "choose", choice }).then(() => setBusy(false));
  };

  const mine = seatOf(view.table, seat);
  const seen = hasSeen(hud, view.table);
  const told = seen.told && phase !== "ended" ? toldOf(view, seat) : null;
  const { settled } = seen;
  const got = view.table.phase === "paid" && mine ? mine.hands.reduce((s, h) => s + h.got, 0) : 0;
  const purse = (view.purses[seat] ?? 0) - (settled ? 0 : got);
  const left = useCountdown(view.deadline, serverNow);
  const waited =
    mine !== null &&
    (view.table.phase === "bet"
      ? !mine.ready && !isEmpty(view, seat)
      : view.table.phase === "turn" && handOf(mine) !== null);
  const dealer = dealerOf(view);
  const over = view.stage === "over" && settled;

  const deal = () => {
    // Only the end of a round has to be seen first. Chips of a friend on their way are no reason to wait.
    if (view.table.phase === "turn" || (view.table.phase === "paid" && !settled)) return;
    if (!mine || mine.ready || view.stage !== "play") return;
    const most = mostOf(view, seat, view.table.phase === "bet" ? mine.bet : 0);
    const much = view.table.phase === "bet" && mine.bet > 0 ? mine.bet : mine.last || 25;
    if (most > 0) lay(Math.min(much, most), "deal");
  };
  // On a computer: H, S, D and P for a choice, and Enter for the cards.
  const keys = useRef<(key: string) => void>(() => {});
  keys.current = (key) => {
    const choice = ({ h: "hit", s: "stand", d: "double", p: "split" } as const)[key];
    if (choice && hud?.ready && view.table.phase === "turn") choose(choice);
    if (key === "enter") deal();
  };
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement | null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (at?.closest("input, textarea, dialog, button")) return;
      keys.current(e.key.toLowerCase());
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const nameOf = (k: number) => players.find((p) => p.id === view.players[k])?.name ?? "Somebody";
  const waitsFor = view.players.filter((_, k) => {
    const own = seatOf(view.table, k);
    if (!own || k === seat || view.away[k]) return false;
    return view.table.phase === "bet"
      ? !own.ready && !isEmpty(view, k)
      : view.table.phase === "turn" && handOf(own) !== null;
  });
  const hint = hint_();
  function hint_(): string {
    if (!hud || view.stage !== "play") return "";
    if (hud.turning) return "Drag up to turn it over yourself";
    if (seat < 0) return "You are watching";
    if (hud.moving || seats < 2 || waited) return "";
    if (isEmpty(view, seat)) {
      return view.config.gifts
        ? "You are empty. A friend can give you some"
        : "You are empty. You can still cheer for your friends";
    }
    if (waitsFor.length === 0 || view.table.phase === "paid") return "";
    const who = waitsFor.map((id) => nameOf(view.players.indexOf(id)));
    return `Waiting for ${who.length > 2 ? `${who.length} friends` : who.join(" and ")}${left === null ? "" : `, ${left} s`}`;
  }

  const point = (e: React.PointerEvent) =>
    e.clientY - (e.currentTarget as HTMLElement).getBoundingClientRect().top;
  const label = (id: string) => (el: HTMLElement | null) => play?.label(id, el);

  return (
    <div className="bj" ref={root}>
      <div
        className="bj-table"
        ref={table}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          play?.sound.tap();
          play?.press(point(e));
        }}
        onPointerMove={(e) => play?.drag(point(e))}
        onPointerUp={() => play?.release()}
        onPointerCancel={() => play?.release()}
      />
      {/* The card back of the site, as the picture for the cards on the table. */}
      <div ref={back} hidden>
        <CardBack width={504} height={704} />
      </div>
      {play && hud && (
        <div className="bj-labels">
          <Sum
            refer={label(DEALER)}
            cards={hud.dealer.cards}
            how={isBust(hud.dealer.cards) ? "lost" : ""}
            who={dealer.name}
            // One card more and it is another number: only in the end it is one.
            done={hud.told}
          />
          {view.table.seats.flatMap((own) =>
            own.hands.map((hand, n) => {
              const id = handId(own.seat, n);
              const said = hud.hands[id];
              if (!said) return null;
              const how = said.outcome ?? (hand === handOf(own) && !hud.moving ? "turn" : "");
              return (
                <Sum
                  key={id}
                  refer={label(id)}
                  cards={said.cards}
                  how={how}
                  who={own.seat === seat ? "You" : nameOf(own.seat)}
                  small={own.seat !== seat}
                  done={hand.done}
                />
              );
            }),
          )}
          {view.players.map((id, k) => {
            if (k === seat) return null;
            const can = view.config.gifts && giftOf(view.purses[seat] ?? 0) > 0;
            const gives = seat >= 0 && can && isEmpty(view, k);
            const has = view.purses[k] ?? 0;
            return (
              <div key={id} className="bj-name" ref={label(`name${k}`)}>
                {gives && settled && view.stage !== "over" && view.table.phase !== "turn" ? (
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => void does({ type: "give", to: id })}
                  >
                    Give {nameOf(k)} {giftOf(view.purses[seat] ?? 0)}
                  </button>
                ) : (
                  <p data-away={view.away[k] || undefined}>
                    <b>{nameOf(k)}</b>
                    <span>{view.away[k] ? "away" : settled ? number(has) : ""}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      <header className="bj-top">
        <Menu view={view} onLeave={leave} />
        <div className="bj-plate">
          <b>{dealer.name}</b>
          <span>{number(hud?.tray ?? view.tray)} chips</span>
          <i style={{ scale: `${Math.min(1, (hud?.tray ?? view.tray) / view.bank)} 1` }} />
        </div>
        {/* Here is the button of the chat. */}
        <span className="bj-round" aria-hidden="true" />
        <p className="bj-rule">{dealer.rule ?? "Win all the chips in the tray"}</p>
      </header>
      {mine && hud && (
        <Bar
          view={view}
          hud={busy ? { ...hud, ready: false } : hud}
          seat={seat}
          own={mine}
          purse={purse}
          left={waited ? left : null}
          onStake={lay}
          onDeal={deal}
          onChoose={choose}
        />
      )}
      {hint && <p className="pill bj-hint">{hint}</p>}
      {told && view.stage === "play" && (
        <div className="bj-told" data-how={told.how} role="status">
          <b>{told.much}</b>
          {told.why && <span>{told.why}</span>}
        </div>
      )}
      {view.stage === "broke" && settled && (
        <NextDealer view={view} onNext={() => void does({ type: "next" })} />
      )}
      {over && (
        <div className="bj-over">
          <GameOver
            headline={endText(view, seats === 1)}
            players={players}
            isOwner={isOwner}
            backToLobby={backToLobby}
          >
            <p>
              {number(view.rounds)} rounds
              {view.best &&
                `. The best one: +${number(view.best.much)}${seats > 1 ? ` for ${nameOf(view.players.indexOf(view.best.player))}` : ""}`}
            </p>
          </GameOver>
        </div>
      )}
      {failed && (
        <div className="paper slip bj-over" role="alert">
          <h2>The table did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

/** What a hand counts, at its place on the table. */
function Sum({
  refer,
  cards,
  how,
  who,
  small = false,
  done,
}: {
  refer(el: HTMLElement | null): void;
  cards: readonly number[];
  how: string;
  who: string;
  small?: boolean;
  /** No more cards come: then an ace is what is best. */
  done: boolean;
}) {
  const text = sumText(cards, done);
  return (
    <p
      ref={refer}
      className="bj-sum"
      data-how={how || undefined}
      data-small={small || undefined}
      hidden={text === ""}
    >
      <span className="bj-unseen">{who}: </span>
      {text}
      {isBust(cards) && <span className="bj-unseen">, over 21</span>}
    </p>
  );
}

/** A bank is broken: who comes next, and what is different with them. */
function NextDealer({ view, onNext }: { view: View; onNext(): void }) {
  const next = DEALERS[view.dealer + 1];
  if (!next) return null;
  return (
    <div className="bj-over">
      <div className="paper slip result">
        <h2 role="status">You broke the bank of {dealerOf(view).name}!</h2>
        <p>
          {next.name} sits down with <b>{number(bankOf(view, view.dealer + 1))} chips</b>.
        </p>
        {next.rule && <blockquote>{next.rule}</blockquote>}
        <button type="button" className="btn primary block" onClick={onNext}>
          Play against {next.name}
        </button>
      </div>
    </div>
  );
}
