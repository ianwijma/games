/**
 * The tables where one result decides for everybody: roulette, the money wheel, three dice, baccarat, two dice and the race of
 * the tin crooks. The rules are in `casino/board.ts`, and what comes out is shown by `betshow.tsx`.
 */
import { type CSSProperties, useImperativeHandle, useState } from "react";
import { AGAIN, type BoardView, FIELD, GO, LATE, mostOn, type Stake, UNDO } from "../casino/board";
import { AGAINST, type BoardName, boardOf, NUMBERS, ONCE, WITH } from "../casino/boards";
import { Before, Mark, resultText, Show } from "./betshow";
import { Clock } from "./blackjack";
import { type CasinoProps, Chips, dollars, type Mate, sumText } from "./casinoparts";

/** What the main button says. */
const GOES: Record<BoardName, string> = {
  roulette: "Spin",
  moneywheel: "Spin",
  dice: "Roll",
  baccarat: "Deal",
  craps: "Throw",
  race: "Run",
};
/** The fields in the order they lie on the cloth. Of roulette without the numbers: those have a cloth of their own. */
const CLOTHS: Record<BoardName, readonly number[]> = {
  roulette: [0, 1, 6, 2, 3, 7, 4, 5, 8].map((k) => k + NUMBERS),
  moneywheel: [0, 1, 2, 3, 4],
  dice: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  baccarat: [0, 2, 1],
  craps: [WITH, AGAINST, ONCE],
  race: [0, 1, 2, 3, 4, 5],
};
const total = (all: readonly Stake[]) => all.reduce((sum, [, much]) => sum + much, 0);
/** What it brought them, without their own bets. */
function endText(net: number, sum: number): string {
  if (net === 0) return `You keep ${dollars(sum)}`;
  return net > 0 ? `You win ${sumText(net)}` : `You lose ${dollars(net)}`;
}
const mateAt = (table: BoardView, mates: readonly Mate[], seat: number | null) => {
  const id = table.mates.find(([at]) => at === seat)?.[1];
  return mates.find((m) => m.id === id);
};
/** What they can do now, or what they wait for, while the chips go down. */
function betText(table: BoardView, mates: readonly Mate[]): string {
  const { game, ready, mine, state, thrower, seat } = table;
  const sum = total(mine);
  if (ready) return "Waiting for the others";
  const [point = 0] = game === "craps" ? state : [];
  if (point > 0) return `The number is ${point}`;
  if (sum > 0) return `${dollars(sum)} on the table`;
  if (thrower !== null && thrower !== seat && table.mates.length > 0) {
    return `${mateAt(table, mates, thrower)?.name ?? "Somebody"} has the dice`;
  }
  return "Choose a chip and tap a field";
}

export function BetBoard({
  table,
  cash,
  keys,
  bet,
  mates,
  handle,
}: CasinoProps & { table: BoardView }) {
  const { game, phase, left, of, chips, most, mine, ready, again, won, decided, result } = table;
  const { round, state, stays, thrower, seat } = table;
  const board = boardOf(game);
  const [choice, setChoice] = useState(0);
  /** The cloth with all numbers is open. */
  const [numbers, setNumbers] = useState(false);
  const chip = chips[choice] ?? 1;
  const open = phase === "bet" && !ready;
  const sum = total(mine);
  const repeats = open && sum === 0 && again > 0 && again <= cash;

  const put = (field: number) => {
    if (!open || chip > cash) return;
    const there = mine.find(([f]) => f === field)?.[1] ?? 0;
    // On a number only small chips fit: then the biggest that does.
    const fits = mostOn(board, field, most, chips, state) - there;
    const real = [...chips].reverse().find((c) => c <= chip && c <= fits);
    if (real !== undefined) bet(FIELD + field, real);
  };
  /** Nobody looks: one more chip on what came out already, the biggest that they have and that fits. */
  const [lateField, lateMost] = table.late ?? [0, 0];
  const late = table.late && [...chips].reverse().find((c) => c <= lateMost && c <= cash);
  const go = () => {
    if (late) bet(LATE, late);
    if (!open) return;
    if (repeats) bet(AGAIN, again);
    if (sum > 0 || repeats) bet(GO, 0);
    setNumbers(false);
  };
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
    if (number) setChoice(Number(number) - 1);
    else if (code === "Backspace") bet(UNDO, 0);
    else if (code === "Space" || code === "Enter" || code === "NumpadEnter") go();
    else return false;
    return true;
  });

  const net = won - decided;
  const says =
    phase === "shows"
      ? "No more bets"
      : phase === "paid"
        ? `${resultText(game, result)}${decided > 0 ? `. ${endText(net, decided)}` : ""}`
        : betText(table, mates);
  const cloth = { table, mates, open, put };
  const all = numbers && phase === "bet";
  // Where one of them throws, the others only say that they are ready.
  const goes = thrower === null || thrower === seat ? GOES[game] : "Ready";
  const wins = (decided > 0 && net > 0) || undefined;
  const slip = late && `Slip ${dollars(late)} on ${board.fields[lateField]?.label.split(",")[0]}`;
  return (
    <div className="cod-bets" data-board={game} data-shows={phase !== "bet" || undefined}>
      {!all && <Before table={table} />}
      {phase !== "bet" && (
        // Over everything there is to bet with: nobody needs that now, and so the picture can be big.
        <div className="cod-stage">
          <Show key={round} table={table} bets={mine} />
          <p className="cod-casino-says" data-won={wins} aria-hidden="true">
            {says}
          </p>
          {slip && (
            <button type="button" className="cod-casino-go" onClick={go}>
              {slip}
              {keys && <kbd>Space</kbd>}
            </button>
          )}
        </div>
      )}
      <div className="cod-cloth">
        {all ? (
          <div className="cod-betspots cod-numbers">
            {Array.from({ length: NUMBERS }, (_, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a field is its number.
              <FieldButton key={n} n={n} {...cloth} />
            ))}
          </div>
        ) : (
          <div className="cod-betspots">
            {CLOTHS[game].map((n) => (
              <FieldButton key={n} n={n} {...cloth} />
            ))}
          </div>
        )}
      </div>
      {!all && (
        <>
          <Clock left={left} of={of} />
          <p className="cod-casino-says" role="status" data-won={wins}>
            {says}
          </p>
        </>
      )}
      <Chips all={chips} on={choice} room={cash} keys={false} off={!open} choose={setChoice}>
        {game === "roulette" && (
          <button
            type="button"
            className="cod-casino-paper"
            aria-pressed={all}
            disabled={phase !== "bet"}
            onClick={() => setNumbers(!numbers)}
          >
            {all ? "Done" : "Numbers"}
          </button>
        )}
      </Chips>
      {!all && (
        <div className="cod-bets-go">
          <button
            type="button"
            className="cod-casino-paper"
            disabled={phase !== "bet" || sum === stays}
            onClick={() => bet(UNDO, 0)}
          >
            Undo
          </button>
          <button
            type="button"
            className="cod-casino-go"
            disabled={!open || (sum === 0 && !repeats)}
            onClick={go}
          >
            {repeats ? `Again ${dollars(again)}` : goes}
            {keys && open && (sum > 0 || repeats) && <kbd>Space</kbd>}
          </button>
        </div>
      )}
    </div>
  );
}

/** "2 to 1", for on the field itself. */
const paysText = (pays: number) => (pays === 0.95 ? "19 to 20" : `${pays} to 1`);
/** With two dice every field says what it wants: that is another thing when there is a number. */
function hopesText(field: number, point: number): string {
  if (field === ONCE) return "wins on 2 to 4, or 9 to 12";
  if (field === WITH) return point > 0 ? `${point} before a 7` : "wins on 7 or 11";
  return point > 0 ? `a 7 before ${point}` : "wins on 2 or 3";
}
const colourOfMate = (mate: Mate | undefined) =>
  ({ "--own": `rgb(${(mate?.colour ?? [196, 184, 212]).join(" ")})` }) as CSSProperties;

/** One field to bet on, with your chips and those of your friends. */
function FieldButton({
  n,
  table,
  mates,
  open,
  put,
}: {
  n: number;
  table: BoardView;
  mates: readonly Mate[];
  open: boolean;
  put: (field: number) => void;
}) {
  const { game, state } = table;
  const board = boardOf(game);
  const field = board.fields[n];
  if (!field) return null;
  const own = table.mine.find(([f]) => f === n)?.[1] ?? 0;
  const others = table.others.flatMap(({ seat, bets }) => {
    const much = bets.find(([f]) => f === n)?.[1];
    return much === undefined ? [] : [{ seat, much, mate: mateAt(table, mates, seat) }];
  });
  const small = game === "roulette" && n < NUMBERS;
  const pays = paysText(board.pays?.(n, state) ?? field.pays);
  const hopes = game === "craps" ? hopesText(n, state[0] ?? 0) : null;
  const said = [
    `${field.label}, ${hopes ? `${hopes}, ` : ""}pays ${pays}`,
    ...(own > 0 ? [`you have ${dollars(own)} on it`] : []),
    ...others.map((o) => `${o.mate?.name ?? "somebody"} has ${dollars(o.much)}`),
  ];
  return (
    <button
      type="button"
      className="cod-betspot"
      data-sign={field.sign}
      data-own={own > 0 || undefined}
      disabled={!open || board.open?.(n, state) === false}
      aria-label={said.join(", ")}
      onClick={() => put(n)}
    >
      <Mark game={game} field={n} />
      {!small && <small>{hopes ?? pays}</small>}
      {own > 0 && <b>{dollars(own)}</b>}
      {others.length > 0 && (
        <span className="cod-tokens">
          {others.map(({ seat, mate }) => (
            <i key={seat} style={colourOfMate(mate)}>
              {(mate?.name ?? "?").slice(0, 1).toUpperCase()}
            </i>
          ))}
        </span>
      )}
    </button>
  );
}
