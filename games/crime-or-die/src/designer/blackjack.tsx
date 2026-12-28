/** The table of blackjack on the screen: the dealer at the top, friends in a row, and your own hand at the thumb. */
import { type CSSProperties, type ReactNode, useImperativeHandle } from "react";
import {
  BET,
  BETS,
  type BlackjackView,
  CHOOSES,
  DEAL,
  DOUBLE,
  type HandView,
  HIT,
  STAND,
  UNDO,
} from "../casino/blackjack";
import { countOf, isNatural } from "../casino/cards";
import { Card, type CasinoProps, Chips, dollars, type Mate, sumText } from "./casinoparts";

/** "16", or "7 or 17" for a hand with an ace that can still be both. */
function countText(cards: readonly number[], open: boolean): string {
  const { sum, soft } = countOf(cards);
  return open && soft && sum < 21 ? `${sum - 10} or ${sum}` : `${sum}`;
}
/** What came of a hand, without what they put in themselves. */
function endText({ outcome, got, bet }: HandView): string {
  if (outcome === "natural") return `Blackjack! ${sumText(got - bet)}`;
  if (outcome === "won") return `You win ${sumText(got - bet)}`;
  if (outcome === "draw") return "A draw. You keep your bet";
  return `You lose ${dollars(bet)}`;
}

export function Blackjack({
  table,
  cash,
  keys,
  bet,
  mates,
  handle,
}: CasinoProps & { table: BlackjackView }) {
  const { phase, left, chips, most, dealer, hands, seat, ready, last } = table;
  const own = hands.find((h) => h.seat === seat);
  const mine = own?.bet ?? 0;
  const cards = own?.cards ?? [];
  const plays = cards.length > 0;
  const choosing = phase === "turn" && plays && !own?.done;
  const doubles = choosing && cards.length === 2 && cash >= mine;
  const again = Math.min(last, most);
  const canAgain = phase === "bet" && mine === 0 && again > 0 && again <= cash;

  const put = (n: number) => {
    const chip = chips[n];
    if (chip !== undefined && phase === "bet" && !ready) bet(BET, chip);
  };
  /** The same bet as the last time, in as few chips as it takes. */
  const repeat = () => {
    if (!canAgain) return;
    let rest = again;
    for (const c of [...chips].reverse()) for (; rest >= c; rest -= c) bet(BET, c);
    bet(DEAL, 0);
  };
  const deal = () => (mine > 0 ? !ready && bet(DEAL, 0) : repeat());
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
    const go = code === "Space" || code === "Enter" || code === "NumpadEnter";
    if (phase === "bet") {
      if (number) put(Number(number) - 1);
      else if (code === "Backspace") bet(UNDO, 0);
      else if (go) deal();
      else return false;
      return true;
    }
    if (choosing && (go || number === "1")) bet(HIT, 0);
    else if (choosing && number === "2") bet(STAND, 0);
    else if (doubles && number === "3") bet(DOUBLE, mine);
    else return go || number !== undefined;
    return true;
  });

  /** A friend behind the dealer coughed, so here it lies open. The dealer does not know that. */
  const [spy, told] = (phase === "turn" && table.hint) || [null, -1];
  const shown = dealer.map((c) => (c < 0 && spy !== null ? told : c));
  const cougher = mates.find((m) => m.id === spy)?.name ?? "Somebody";
  const others = hands.filter((h) => h.seat !== seat);
  const waits = phase === "turn" && plays && own?.done && hands.some((h) => h.bet > 0 && !h.done);
  const says =
    phase === "paid" && own?.outcome
      ? endText(own)
      : phase === "dealer"
        ? "The dealer draws"
        : phase === "bet"
          ? ready
            ? "Waiting for the others"
            : mine > 0
              ? `${dollars(mine)} on the table`
              : `Up to ${dollars(most)}`
          : waits
            ? "Waiting for the others"
            : !plays
              ? "You are in from the next round"
              : countOf(cards).sum > 21
                ? "Too much"
                : "Another card?";
  return (
    <div className="cod-blackjack">
      <div className="cod-felt">
        <Hand label={spy === null ? "Dealer" : `Dealer, says ${cougher}`} cards={shown} />
        {others.length > 0 && (
          <ul className="cod-mates">
            {others.map((h) => (
              <Other key={h.seat} hand={h} mate={mateAt(table, mates, h.seat)} />
            ))}
          </ul>
        )}
        <Hand
          label={mine > 0 ? `You, ${dollars(mine)}` : "You"}
          {...{ cards, open: choosing, big: true }}
        />
      </div>
      <Clock left={left} of={phase === "turn" ? CHOOSES : BETS} />
      <p
        className="cod-casino-says"
        role="status"
        data-won={own?.outcome === "won" || own?.outcome === "natural" || undefined}
      >
        {says}
      </p>
      {phase === "bet" ? (
        <>
          <Chips
            all={chips}
            on={null}
            room={Math.min(cash, most - mine)}
            keys={keys}
            off={ready}
            choose={put}
          >
            <button
              type="button"
              className="cod-casino-paper"
              disabled={mine === 0}
              onClick={() => bet(UNDO, 0)}
            >
              Undo
            </button>
          </Chips>
          <Go off={ready || (mine === 0 && !canAgain)} act={deal} keys={keys}>
            {mine > 0 ? "Deal" : canAgain ? `Again ${dollars(again)}` : "Put a chip down"}
          </Go>
        </>
      ) : (
        <>
          <div className="cod-moves">
            <button type="button" disabled={!choosing} onClick={() => bet(STAND, 0)}>
              Stand {keys && <kbd>2</kbd>}
            </button>
            <button type="button" disabled={!doubles} onClick={() => bet(DOUBLE, mine)}>
              Double {keys && <kbd>3</kbd>}
            </button>
          </div>
          <Go off={!choosing} act={() => bet(HIT, 0)} keys={keys}>
            Hit
          </Go>
        </>
      )}
    </div>
  );
}

function Go({
  off,
  keys,
  act,
  children,
}: {
  off: boolean;
  keys: boolean;
  act: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="cod-casino-go" disabled={off} onClick={act}>
      {children}
      {keys && !off && <kbd>Space</kbd>}
    </button>
  );
}

/** The time that is left for all of them. It is always there, so nothing below it moves. */
export function Clock({ left, of }: { left: number | null; of: number }) {
  const style = { "--part": left === null ? 0 : left / of } as CSSProperties;
  return (
    <div className="cod-casino-clock" data-late={(left ?? 9) < 3 || undefined} style={style}>
      {left !== null && <time>{Math.ceil(left)} s</time>}
    </div>
  );
}

/** `open`: more cards can come, so an ace can still be two things. */
function Hand({
  label,
  cards,
  open = false,
  big = false,
}: {
  label: string;
  cards: readonly number[];
  open?: boolean;
  big?: boolean;
}) {
  const { sum } = countOf(cards);
  return (
    <div className="cod-hand" data-big={big || undefined} data-over={sum > 21 || undefined}>
      <span>
        {label}
        {cards.length > 0 && (
          <b>
            {isNatural(cards) ? "Blackjack" : sum > 21 ? `${sum}, over` : countText(cards, open)}
          </b>
        )}
      </span>
      <div>
        {cards.map((c, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a card stays where it was dealt.
          <Card key={n} card={c} />
        ))}
      </div>
    </div>
  );
}

const mateAt = (table: BlackjackView, mates: readonly Mate[], seat: number): Mate | null => {
  const id = table.mates.find(([at]) => at === seat)?.[1];
  return mates.find((m) => m.id === id) ?? null;
};
/** What a friend at the table has, in one line. */
function Other({ hand, mate }: { hand: HandView; mate: Mate | null }) {
  const { cards, bet, outcome, got, done } = hand;
  const { sum } = countOf(cards);
  const says = outcome
    ? outcome === "draw"
      ? "draw"
      : outcome === "lost"
        ? `-${dollars(bet)}`
        : sumText(got - bet)
    : cards.length > 0
      ? sum > 21
        ? "over"
        : `${countText(cards, !done)}${done ? ", stands" : ""}`
      : bet > 0
        ? dollars(bet)
        : "no bet";
  return (
    <li style={mate ? ({ "--own": `rgb(${mate.colour.join(" ")})` } as CSSProperties) : undefined}>
      <i aria-hidden="true">{(mate?.name ?? "?").slice(0, 1).toUpperCase()}</i>
      <span>{mate?.name ?? "Somebody"}</span>
      <b data-won={outcome === "won" || outcome === "natural" || undefined}>{says}</b>
    </li>
  );
}
