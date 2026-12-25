/**
 * The tables where one result decides for everybody: roulette, the money wheel, three dice and baccarat. The rules are in
 * `casino/board.ts`, and what comes out is shown by `betshow.tsx`.
 */
import { type CSSProperties, useImperativeHandle, useState } from "react";
import {
  AGAIN,
  BOARD_BETS,
  type BoardView,
  FIELD,
  GO,
  mostOn,
  type Stake,
  UNDO,
} from "../casino/board";
import { BOARDS, type BoardName, type Field, NUMBERS } from "../casino/boards";
import { Before, Mark, resultText, Show } from "./betshow";
import { Clock } from "./blackjack";
import { type CasinoProps, Chips, dollars, type Mate, sumText } from "./casinoparts";

/** What the main button says. */
const GOES: Record<BoardName, string> = {
  roulette: "Spin",
  moneywheel: "Spin",
  dice: "Roll",
  baccarat: "Deal",
};
/** The fields in the order they lie on the cloth. Of roulette without the numbers: those have a cloth of their own. */
const CLOTHS: Record<BoardName, readonly number[]> = {
  roulette: [0, 1, 6, 2, 3, 7, 4, 5, 8].map((k) => k + NUMBERS),
  moneywheel: [0, 1, 2, 3, 4],
  dice: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  baccarat: [0, 2, 1],
};
const total = (all: readonly Stake[]) => all.reduce((sum, [, much]) => sum + much, 0);
/** What it brought them, without their own bets. */
function endText(net: number, sum: number): string {
  if (net === 0) return `You keep ${dollars(sum)}`;
  return net > 0 ? `You win ${sumText(net)}` : `You lose ${dollars(net)}`;
}

export function BetBoard({
  table,
  cash,
  keys,
  bet,
  mates,
  handle,
}: CasinoProps & { table: BoardView }) {
  const { game, phase, left, chips, most, mine, ready, again, won, plays, round, result } = table;
  const board = BOARDS[game];
  const [choice, setChoice] = useState(0);
  /** The cloth with all numbers is open. */
  const [numbers, setNumbers] = useState(false);
  const chip = chips[choice] ?? 1;
  const open = phase === "bet" && !ready;
  const sum = total(mine);
  const canAgain = open && sum === 0 && again > 0 && again <= cash;

  const put = (field: number) => {
    if (!open || chip > cash) return;
    const there = mine.find(([f]) => f === field)?.[1] ?? 0;
    // On a number only small chips fit: then the biggest that does.
    const fits = mostOn(board, field, most, chips) - there;
    const real = [...chips].reverse().find((c) => c <= chip && c <= fits);
    if (real !== undefined) bet(FIELD + field, real);
  };
  const go = () => {
    if (!open) return;
    if (canAgain) bet(AGAIN, again);
    if (sum > 0 || canAgain) bet(GO, 0);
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

  const net = won - sum;
  const says =
    phase === "shows"
      ? "No more bets"
      : phase === "paid"
        ? `${resultText(game, result)}${plays ? `. ${endText(net, sum)}` : ""}`
        : ready
          ? "Waiting for the others"
          : sum > 0
            ? `${dollars(sum)} on the table`
            : "Choose a chip and tap a field";
  const cloth = { table, mates, open, put };
  const all = numbers && phase === "bet";
  return (
    <div className="cod-bets" data-board={game}>
      {!all && <Before table={table} />}
      <div className="cod-cloth">
        {phase !== "bet" ? (
          <Show key={round} table={table} bets={mine} />
        ) : all ? (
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
          <Clock left={left} of={BOARD_BETS} />
          <p className="cod-casino-says" role="status" data-won={(plays && net > 0) || undefined}>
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
            disabled={phase !== "bet" || sum === 0}
            onClick={() => bet(UNDO, 0)}
          >
            Undo
          </button>
          <button
            type="button"
            className="cod-casino-go"
            disabled={!open || (sum === 0 && !canAgain)}
            onClick={go}
          >
            {canAgain ? `Again ${dollars(again)}` : GOES[game]}
            {keys && open && (sum > 0 || canAgain) && <kbd>Space</kbd>}
          </button>
        </div>
      )}
    </div>
  );
}

/** "2 to 1", for on the field itself. */
const paysText = ({ pays }: Field) => (pays === 0.95 ? "19 to 20" : `${pays} to 1`);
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
  const field = BOARDS[table.game].fields[n];
  if (!field) return null;
  const own = table.mine.find(([f]) => f === n)?.[1] ?? 0;
  const others = table.others.flatMap(({ seat, bets }) => {
    const much = bets.find(([f]) => f === n)?.[1];
    const id = table.mates.find(([at]) => at === seat)?.[1];
    return much === undefined ? [] : [{ seat, much, mate: mates.find((m) => m.id === id) }];
  });
  const small = table.game === "roulette" && n < NUMBERS;
  const said = [
    `${field.label}, pays ${paysText(field)}`,
    ...(own > 0 ? [`you have ${dollars(own)} on it`] : []),
    ...others.map((o) => `${o.mate?.name ?? "somebody"} has ${dollars(o.much)}`),
  ];
  return (
    <button
      type="button"
      className="cod-betspot"
      data-sign={field.sign}
      data-own={own > 0 || undefined}
      disabled={!open}
      aria-label={said.join(", ")}
      onClick={() => put(n)}
    >
      <Mark game={table.game} field={n} />
      {!small && <small>{paysText(field)}</small>}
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
