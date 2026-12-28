/** Fast poker on the screen: the table with its cards, the others, and your own two at the thumb. See `casino/poker.ts`. */
import { type CSSProperties, useImperativeHandle } from "react";
import {
  IN,
  MOST,
  OUT,
  POKER_TIME,
  type PokerSeat,
  type PokerView,
  STAY,
  TWICE,
} from "../casino/poker";
import { worthOf } from "../casino/ranks";
import { Clock } from "./blackjack";
import { Card, type CasinoProps, dollars, type Mate, sumText } from "./casinoparts";

/** Where the cards lie that everybody can use. */
const PLACES = [0, 1, 2, 3, 4] as const;

/** The name of a friend, or which guest of the casino it is. */
function whoIs(table: PokerView, mates: readonly Mate[], seat: number) {
  const id = table.mates.find(([at]) => at === seat)?.[1];
  const mate = mates.find((m) => m.id === id);
  const guests = table.seats.filter((s) => s.guest);
  const number = guests.findIndex((s) => s.seat === seat) + 1;
  return { name: mate?.name ?? (number > 0 ? `Guest ${number}` : "Somebody"), mate };
}
/** What somebody has with the cards on the table. */
const handOf = (s: PokerSeat, table: PokerView) => worthOf([...s.cards, ...table.board]).name;
const small = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1);

/** One sentence: what happens now, or how it ended. */
function saysOf(table: PokerView, mates: readonly Mate[], cash: number): string {
  const { phase, first, seats, seat, price } = table;
  const own = seats.find((s) => s.seat === seat);
  if (phase === "wait") {
    if (cash < first * MOST) return `You need ${dollars(first * MOST)} on you to play`;
    return own?.plays ? "Waiting for the others" : `A hand costs ${dollars(first)} or more`;
  }
  if (phase === "show") {
    const winners = seats.filter((s) => s.got > 0);
    if (own && own.got > 0) {
      const net = own.got - own.put;
      return winners.length > 1 ? `You share it, ${sumText(net)}` : `You win ${sumText(net)}`;
    }
    const [best] = winners;
    if (!best) return "Everybody is out";
    const { name } = whoIs(table, mates, best.seat);
    const open = best.cards.some((c) => c >= 0);
    return open ? `${name} wins with ${small(handOf(best, table))}` : `${name} wins`;
  }
  if (!own?.plays) return "You are in from the next hand";
  if (own.out) return "You are out";
  if (own.done) return "Waiting for the others";
  if (phase === "raised") {
    const raiser = seats.find((s) => s.twice);
    return `${whoIs(table, mates, raiser?.seat ?? -1).name} doubled. ${dollars(price)} more?`;
  }
  return "Stay, double or out?";
}

export function Poker({
  table,
  cash,
  keys,
  bet,
  mates,
  handle,
}: CasinoProps & { table: PokerView }) {
  const { phase, left, first, price, board, pot, seats, seat, hand } = table;
  const own = seats.find((s) => s.seat === seat);
  const others = seats.filter((s) => s.seat !== seat);
  const chooses = Boolean(own?.plays && !own.out && !own.done);
  const open = (phase === "step" || phase === "raised") && chooses;
  const rich = cash >= first * MOST;
  const between = phase === "wait" || phase === "show";
  /** The main button, for the thumb and for the space bar. */
  const main = between
    ? {
        label: phase === "show" ? "Next hand" : "Deal me in",
        off: !rich || Boolean(own?.done),
        act: () => bet(IN, 0),
      }
    : {
        label: `${phase === "raised" ? "Follow" : "Stay"} ${dollars(price)}`,
        off: !open || cash < price,
        act: () => bet(STAY, price),
      };
  const doubles = phase === "step" && open && cash >= price * 2;
  const leaves = open || (phase === "wait" && Boolean(own?.plays));
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-3])$/.exec(code)?.[1];
    const go = code === "Space" || code === "Enter" || code === "NumpadEnter";
    if (go || number === "1") {
      if (!main.off) main.act();
    } else if (number === "2") {
      if (leaves) bet(OUT, 0);
    } else if (number === "3") {
      if (doubles) bet(TWICE, price * 2);
    } else return false;
    return true;
  });
  return (
    <div className="cod-poker">
      <div className="cod-felt">
        <div className="cod-hand cod-fivecards">
          <span>
            Pot <b>{dollars(pot)}</b>
          </span>
          <div>
            {PLACES.map((k) => {
              const card = board[k];
              return card === undefined ? (
                <i key={k} className="cod-nocard" />
              ) : (
                <Card key={k} card={card} />
              );
            })}
          </div>
        </div>
        <ul className="cod-mates">
          {others.map((s) => (
            <Other key={s.seat} seat={s} table={table} {...whoIs(table, mates, s.seat)} />
          ))}
        </ul>
        <div className="cod-hand" data-big data-over={own?.out || undefined}>
          <span>
            {own && own.put > 0 ? `You, ${dollars(own.put)} in` : "You"}
            {hand && <b>{hand}</b>}
          </span>
          <div>
            {(own?.cards ?? []).map((c, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a card stays where it was dealt.
              <Card key={k} card={c} />
            ))}
          </div>
        </div>
      </div>
      <Clock left={left} of={phase === "show" ? POKER_TIME.show : POKER_TIME[phase]} />
      <p className="cod-casino-says" role="status" data-won={(own?.got ?? 0) > 0 || undefined}>
        {saysOf(table, mates, cash)}
      </p>
      <div className="cod-moves">
        <button type="button" disabled={!leaves} onClick={() => bet(OUT, 0)}>
          Out {keys && <kbd>2</kbd>}
        </button>
        <button type="button" disabled={!doubles} onClick={() => bet(TWICE, price * 2)}>
          Double {dollars(price * 2)} {keys && <kbd>3</kbd>}
        </button>
      </div>
      <button type="button" className="cod-casino-go" disabled={main.off} onClick={main.act}>
        {main.label}
        {keys && !main.off && <kbd>Space</kbd>}
      </button>
    </div>
  );
}

/** Somebody else at the table, in one line: what they did, and at the end their cards. */
function Other({
  seat: s,
  table,
  name,
  mate,
}: {
  seat: PokerSeat;
  table: PokerView;
  name: string;
  mate: Mate | undefined;
}) {
  const { phase } = table;
  const shows = phase === "show" && s.cards.some((c) => c >= 0);
  const says = !s.plays
    ? "looks on"
    : s.out
      ? "out"
      : phase === "wait"
        ? "is in"
        : phase === "show"
          ? ""
          : phase === "raised" && s.twice
            ? "doubled"
            : s.done
              ? "chose"
              : "thinks";
  return (
    <li
      data-out={s.out || !s.plays || undefined}
      style={mate ? ({ "--own": `rgb(${mate.colour.join(" ")})` } as CSSProperties) : undefined}
    >
      <i aria-hidden="true">{s.guest ? name.slice(-1) : name.slice(0, 1).toUpperCase()}</i>
      {shows ? (
        // Their cards take the place of their name, and who wins stands below in words.
        <span className="cod-shown">
          <span className="cod-hidden">{`${name}, ${handOf(s, table)}`}</span>
          {s.cards.map((c, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a card stays where it was dealt.
            <Card key={k} card={c} />
          ))}
        </span>
      ) : (
        <span>{name}</span>
      )}
      <b data-won={s.got > 0 || undefined}>{s.got > 0 ? sumText(s.got - s.put) : says}</b>
    </li>
  );
}
