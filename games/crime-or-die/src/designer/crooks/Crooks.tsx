/**
 * "Tin Crooks" on the screen of who sits at the machine: the race in a window, and six tiles to bet on, to jump to, or to throw a
 * banana at. The rules and the prices are in `casino/crooks.ts`, and the race itself in `@games/race`.
 */
import { aboutCrook, COLOURS, crook, everybody, percent } from "@games/race";
import { cornersOf, type Look, Pointer, soundStore } from "@games/react";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AGAIN,
  CHIP,
  GO,
  jumpTo,
  MOVE,
  mostOn,
  says,
  TAKE,
  taps,
  UNDO,
  worthOf,
} from "../../casino/crooks";
import type { CrooksView } from "../../casino/crooksview";
import { detailOf } from "../../draw/detail";
import { type CasinoProps, Chips, Clock, dollars, type Mate, sumText } from "../casinoparts";
import { useComfort } from "../comfort";
import { loudNow } from "../loud";
import { type Hint, hintFor, knownNow, learned } from "./help";
import { createShow, type Hud, type Show } from "./show";
import "./crooks.css";

const NOTHING = () => () => {};
/** Milliseconds that a tile waits for an answer, and that a reason stays there. */
const [ANSWERS, READ] = [1800, 2200] as const;
/** For on a tile: a big amount in thousands. */
const short = (n: number): string => (n < 9999.5 ? dollars(n) : `$${Math.round(n / 1000)}K`);

export function Crooks(props: CasinoProps & { table: CrooksView }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const { box, show, hud, failed } = useShow(table, mates);
  const view = hud?.view ?? table;
  const { way, chips, put, who, ready, ticket, tricks } = view;
  const stage = hud?.stage ?? "bet";
  const chances = hud?.chances ?? [];
  const bets = stage === "bet" && table.phase === "bet" && !ready && !failed && hud !== null;
  const races = stage === "race" && hud !== null && hud.first === null && ticket !== null;
  const [choice, setChoice] = useState(0);
  const chip = chips[choice] ?? 1;
  const again = bets && put === 0 && table.again && table.again.much <= cash ? table.again : null;

  /** Why nothing happened. */
  const [reason, setReason] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setReason(null), READ);
    return () => clearTimeout(timer);
  }, [reason]);
  /** The tile that they tapped, until the machine answers. */
  const [asked, setAsked] = useState<number | null>(null);
  const answer = JSON.stringify([ticket, tricks, stage]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: anything new is the answer
  useEffect(() => setAsked(null), [answer]);
  useEffect(() => {
    if (asked === null) return;
    // It does not count, such as a trick that costs more by now. Never without a word: it is about money.
    const timer = setTimeout(() => {
      setAsked(null);
      setReason({ text: "Too late. Tap again" });
    }, ANSWERS);
    return () => clearTimeout(timer);
  }, [asked]);

  // --- A few words for who never saw this machine ---
  const root = useRef<HTMLDivElement>(null);
  const [known, setKnown] = useState(knownNow);
  /** They did something in this race: then they know how. */
  const [did, setDid] = useState(false);
  const rides = races && ticket?.who !== null;
  const hint = known[way]
    ? null
    : hintFor({ way, stage, bets, put, tick: hud?.tick ?? 0, rides, did });
  useEffect(() => {
    if (stage === "bet") setDid(false);
    if (stage !== "home" || put === 0) return;
    learned(way);
    setKnown(knownNow());
  }, [stage, put, way]);

  const puts = (lane: number) => {
    const most = mostOn(chances[lane] ?? 0, view);
    const full = () => setReason({ text: `${dollars(most)} is the most on ${crook(lane)} now` });
    // What lies there already goes along to another one, and more chips go on top.
    if (put > 0 && lane !== who) {
      if (put > most) return full();
      bet(says(MOVE + lane), 0);
      return;
    }
    const fits = [...chips].reverse().find((c) => c <= chip && put + c <= most && c <= cash);
    if (fits !== undefined) bet(says(CHIP + lane), fits);
    else if (cash < (chips[0] ?? 1)) setReason({ text: "Not enough cash" });
    else full();
  };
  const tap = (lane: number) => {
    setReason(null);
    if (bets) return puts(lane);
    if (!races || !hud || !ticket || ticket.who === null) return;
    if (hud.poses[lane]?.caught) return setReason({ text: `The cop has ${crook(lane)}` });
    if (way === "jump") {
      if (lane === ticket.who) return;
      if (jumpTo(ticket, lane, chances, view.pays) === null) {
        return setReason({ text: `${crook(lane)} would pay more than there is in the safe` });
      }
      setAsked(lane);
      setDid(true);
      bet(taps(hud.tick, lane), 0);
      return;
    }
    if (tricks <= 0) return setReason({ text: "You have no tricks left" });
    const price = hud.prices[lane] ?? null;
    if (price === null) return setReason({ text: "Not now" });
    if (price > cash) return setReason({ text: "Not enough cash" });
    setAsked(lane);
    setDid(true);
    bet(taps(hud.tick, lane), price);
  };
  const worth = races && ticket ? Math.round(worthOf(ticket, chances)) : 0;
  const takes = way === "jump" && races && ticket?.who !== null && worth > 0;
  const goes = bets && (put > 0 || again !== null);
  const next = stage === "home" && table.phase === "paid" && !table.ready;
  const go = () => {
    if (takes && hud) {
      setReason(null);
      setAsked(TAKE);
      setDid(true);
      bet(taps(hud.tick, TAKE), 0);
    }
    if (next) bet(says(GO), 0);
    if (!goes) return;
    if (again) bet(says(AGAIN), again.much);
    bet(says(GO), 0);
  };
  useImperativeHandle(handle, () => (code: string) => {
    const lane = /^(?:Digit|Numpad)([1-6])$/.exec(code)?.[1];
    if (lane) tap(Number(lane) - 1);
    else if (code === "Backspace") bet(says(UNDO), 0);
    else if (code === "Space" || code === "Enter" || code === "NumpadEnter") go();
    else return false;
    return true;
  });

  const line = reason?.text ?? textOf(view, hud, stage);
  const net = view.won - view.put;
  const won = (stage === "home" && view.put > 0 && net > 0) || undefined;
  return (
    <div className="cod-crooks" ref={root} data-way={way} data-stage={stage}>
      <p className="cod-cabinet-top">
        <strong>Tin Crooks</strong>
        <span>{way === "jump" ? "Jump over" : "Dirty tricks"}</span>
      </p>
      <div className="cod-crooks-view">
        <div
          ref={box}
          className="cod-crooks-track"
          role="img"
          aria-label="Six tin crooks run to a car, and a tin cop comes after them"
          // A crook in the picture is as good as its tile.
          onPointerDown={(e) => {
            const { left, top } = e.currentTarget.getBoundingClientRect();
            if (stage !== "home" && show) tap(show.laneUnder(e.clientX - left, e.clientY - top));
          }}
        />
        {hud && stage === "race" && <Way hud={hud} />}
        {stage !== "race" && (
          <ol className="cod-crooks-before" aria-label="Who won the last races, the newest first">
            {view.before.map((lane, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they only move on.
              <li key={k} style={{ "--c": COLOURS[lane] } as CSSProperties}>
                <span className="cod-hidden">{lane < 0 ? "Nobody" : crook(lane)}</span>
              </li>
            ))}
          </ol>
        )}
        {hud?.said && stage === "race" && <em key={hud.said.id}>{hud.said.text}</em>}
        {failed && <em>Out of order: it needs a newer browser</em>}
      </div>
      <fieldset
        className="cod-crooks-tiles"
        aria-label={bets ? "Bet on one of them" : "The crooks"}
      >
        {everybody.map((lane) => (
          <Tile
            key={lane}
            {...{ lane, view, hud, stage, mates, chip }}
            chosen={lane === who}
            waits={lane === asked}
            tap={() => tap(lane)}
          />
        ))}
      </fieldset>
      {stage === "bet" && <Clock left={view.left} of={view.of} />}
      <p className="cod-casino-says" role="status" data-won={won}>
        {line}
      </p>
      {stage === "bet" && (
        <Chips
          {...{ all: chips, on: choice, room: cash, keys: false, off: !bets, choose: setChoice }}
        />
      )}
      <div className="cod-bets-go">
        {stage === "bet" && (
          <button
            type="button"
            className="cod-casino-paper"
            disabled={stage !== "bet" || put === 0}
            onClick={() => bet(says(UNDO), 0)}
          >
            Undo
          </button>
        )}
        <button
          type="button"
          className="cod-casino-go"
          disabled={!goes && !takes && !next}
          // A price is only good for a moment, so it counts as soon as a finger is there.
          onPointerDown={() => takes && go()}
          onClick={(e) => (!takes || e.detail === 0) && go()}
        >
          {takes
            ? `Take ${dollars(worth)}`
            : again
              ? `${dollars(again.much)} on ${crook(again.who)} again`
              : stage === "race"
                ? raceText(view)
                : stage === "home"
                  ? "Next race"
                  : ready
                    ? "Waiting for the others"
                    : "Go"}
          {keys && (goes || takes || next) && <kbd>Space</kbd>}
        </button>
      </div>
      <Help {...{ hint, hud, who, root }} />
    </div>
  );
}
/** The words of the first race, with an arrow to what they are about. */
function Help({
  hint,
  hud,
  who,
  root,
}: {
  hint: Hint | null;
  hud: Hud | null;
  who: number | null;
  root: { current: HTMLDivElement | null };
}) {
  const id = hint?.id ?? null;
  const latest = useRef({ hint, hud, who });
  latest.current = { hint, hud, who };
  /** Whose tile it is about. It stays that one, also when somebody else is in front a moment later. */
  const lane = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chosen once for every hint
  useEffect(() => {
    const { hint: now, hud: seen, who: own } = latest.current;
    if (!now || !seen) return;
    const best = seen.chances.indexOf(Math.max(...seen.chances));
    const other = seen.order.find((n) => n !== own && !seen.poses[n]?.caught);
    lane.current = now.aim === "leader" ? (other ?? 0) : Math.max(0, best);
  }, [id]);
  const look = useCallback<Look>((el, box) => {
    const { hint: now, who: own } = latest.current;
    const tiles = [...el.querySelectorAll(".cod-crook")].map((it) => cornersOf(box(it), 2, 6));
    const button = el.querySelector(".cod-casino-go");
    const aim = now?.aim === "go" ? button && cornersOf(box(button), 2, 8) : tiles[lane.current];
    if (!now || !aim) return null;
    const yours = own === null ? undefined : tiles[own];
    return {
      room: { left: 0, top: 0, right: el.clientWidth, bottom: el.clientHeight },
      aims: [aim],
      lit: now.id === "go" ? [] : now.id === "trick" ? (yours ? [yours] : []) : tiles,
      rest: [],
    };
  }, []);
  return (
    <Pointer {...{ id, look, root }}>
      <div aria-live="polite">
        <b>{hint?.title}</b>
        <p>{hint?.text}</p>
      </div>
    </Pointer>
  );
}
/** What the big button says while there is nothing to press. */
function raceText({ ticket, tricks, way }: CrooksView): string {
  if (!ticket) return "They run";
  if (ticket.who === null) return "You have your money";
  if (way === "jump") return "They run";
  return tricks === 1 ? "1 trick left" : tricks > 0 ? `${tricks} tricks left` : "No tricks left";
}
/** What they can do now, or how it ended. */
function textOf(view: CrooksView, hud: Hud | null, stage: Hud["stage"]): string {
  const { put, who, ticket, way, tricks, won, before } = view;
  if (stage === "bet") {
    if (who === null || put === 0) return "Who gets to the car first? Tap one";
    return `${dollars(put)} on ${crook(who)}. ${aboutCrook(who, []).more}`;
  }
  if (stage === "home") {
    const first = hud?.first ?? before[0] ?? -1;
    const ends = first < 0 ? "The cop has them all" : `${crook(first)} gets away`;
    if (put === 0) return ends;
    return `${ends}: ${sumText(won - put)}`;
  }
  if (!ticket) return "You did not bet, so you only look";
  if (ticket.who === null) return `You took ${dollars(ticket.pays)}`;
  if (way === "tricks") {
    if (tricks <= 0) return `${crook(ticket.who)} pays ${dollars(ticket.pays)}`;
    return "Yours: a turn. Others: a banana";
  }
  return `${crook(ticket.who)} pays ${dollars(ticket.pays)}. Tap to jump`;
}

/** One crook: how often it wins from here, and what it brings, or what a trick costs. */
function Tile({
  lane,
  view,
  hud,
  stage,
  mates,
  chip,
  chosen,
  waits,
  tap,
}: {
  lane: number;
  view: CrooksView;
  hud: Hud | null;
  stage: Hud["stage"];
  mates: readonly Mate[];
  chip: number;
  chosen: boolean;
  waits: boolean;
  tap(): void;
}) {
  const { ticket, way, put, tricks } = view;
  const chance = hud?.chances[lane] ?? 0;
  const caught = hud?.poses[lane]?.caught ?? false;
  const runs = stage === "race" && ticket !== null && ticket.who !== null;
  const price = runs && way === "tricks" && tricks > 0 ? (hud?.prices[lane] ?? null) : null;
  const pays =
    stage === "bet"
      ? chance > 0 && (put || chip) <= mostOn(chance, view)
        ? (put || chip) / chance
        : null
      : runs && way === "jump"
        ? lane === ticket.who
          ? ticket.pays
          : jumpTo(ticket, lane, hud?.chances ?? [], view.pays)
        : null;
  const [banana, turn] = [price !== null && !chosen, price !== null && chosen];
  const below = pays !== null ? short(pays) : price !== null ? dollars(price) : "–";
  const friends = view.others.filter((o) => o.who === lane);
  const nameOf = (seat: number) => mateAt(view, mates, seat);
  const said = [
    crook(lane),
    ...(caught ? ["the cop has them"] : [`wins ${percent(chance)}`]),
    ...(pays !== null ? [`brings ${dollars(pays)}`] : []),
    ...(banana ? [`a banana for ${dollars(price ?? 0)}`] : []),
    ...(turn ? [`an extra turn for ${dollars(price ?? 0)}`] : []),
    ...friends.map(({ seat }) => `also of ${nameOf(seat)?.name ?? "somebody"}`),
  ];
  return (
    <button
      type="button"
      className="cod-crook"
      style={{ "--c": COLOURS[lane] } as CSSProperties}
      aria-label={said.join(", ")}
      aria-pressed={chosen}
      data-waits={waits || undefined}
      data-caught={caught || undefined}
      onPointerDown={tap}
      onClick={(e) => e.detail === 0 && tap()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span>{crook(lane)}</span>
      <b>{caught ? "✕" : percent(chance)}</b>
      <small>
        {banana && <Banana />}
        {turn && <Key />}
        {caught ? "" : below}
      </small>
      {friends.length > 0 && (
        <span className="cod-tokens">
          {friends.map(({ seat }) => (
            <i key={seat} style={colourOf(nameOf(seat))}>
              {(nameOf(seat)?.name ?? "?").slice(0, 1).toUpperCase()}
            </i>
          ))}
        </span>
      )}
    </button>
  );
}
const mateAt = ({ mates: sits }: CrooksView, mates: readonly Mate[], seat: number) => {
  const id = sits.find(([at]) => at === seat)?.[1];
  return mates.find((m) => m.id === id);
};
const colourOf = (mate: Mate | undefined) =>
  ({ "--own": `rgb(${(mate?.colour ?? [196, 184, 212]).join(" ")})` }) as CSSProperties;
const Banana = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M12 1h2l1 3c1 5-3 10-9 11-2 .3-4-.4-5-2 5 0 9-4 10-9z" fill="#ffd23c" />
  </svg>
);
const Key = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path
      d="M4 1a3.500 3.500 0 0 1 4 3 3.500 3.500 0 0 1 4-3 3.500 3.500 0 1 1-2.500 6.500L9 9v6H7V9l-.5-1.500A3.500 3.500 0 1 1 4 1z"
      fill="#ffc76a"
    />
  </svg>
);

/** The whole way from above: who is where, and how far the cop is. */
function Way({ hud }: { hud: Hud }) {
  const { poses, length, cop, view, order } = hud;
  const at = (cell: number) => `${Math.max(0, Math.min(1, cell / length)) * 100}%`;
  return (
    <div className="cod-crooks-way" aria-hidden="true">
      <i data-cop style={{ left: at(cop) }} />
      {/* The first one lies on top. */}
      {[...order].reverse().map((lane) => (
        <i
          key={lane}
          data-own={lane === view.who || undefined}
          data-caught={poses[lane]?.caught || undefined}
          style={{ left: at(poses[lane]?.cell ?? 0), background: COLOURS[lane] }}
        />
      ))}
    </div>
  );
}

/** The picture of the race, as long as they sit here. */
function useShow(table: CrooksView, mates: readonly Mate[]) {
  const box = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ table, mates });
  latest.current = { table, mates };
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(useComfort().detail);
  const { way } = table;
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    let made: Show;
    try {
      made = createShow(place, {
        ...{ way, pixel, volume: 0.8 * loudNow().all },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        nameAt: (seat) =>
          mateAt(latest.current.table, latest.current.mates, seat)?.name ?? "Somebody",
      });
    } catch (error) {
      console.error(error);
      return setFailed(true);
    }
    const loud = () => {
      made.sound.on = soundStore.get();
    };
    loud();
    const hush = soundStore.subscribe(loud);
    const size = () => {
      if (place.clientWidth > 0) made.resize(place.clientWidth, place.clientHeight);
    };
    const watch = new ResizeObserver(size);
    watch.observe(place);
    size();
    const touch = () => made.sound.tap();
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    // They touched something to sit down here.
    touch();
    made.see(latest.current.table);
    setShow(made);
    return () => {
      hush();
      watch.disconnect();
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      made.dispose();
      setShow(null);
    };
  }, [way, pixel]);
  useEffect(() => show?.see(table), [show, table]);
  const hud = useSyncExternalStore(
    show?.watch ?? NOTHING,
    () => show?.hud ?? null,
    () => null,
  );
  return { box, show, hud, failed };
}
