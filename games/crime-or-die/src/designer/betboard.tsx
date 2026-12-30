/**
 * The tables where one result decides for everybody: the money wheel, three dice, baccarat, two dice and the race of the tin
 * crooks. The rules are in `casino/board.ts`, and what comes out is shown by `betshow.tsx`. Roulette goes by the same rules, but
 * has a real table: see `roulette/Roulette.tsx`.
 */
import { type CSSProperties, useImperativeHandle, useState } from "react";
import { AGAIN, type BoardView, FIELD, GO, LATE, mostOn, type Stake, UNDO } from "../casino/board";
import { AGAINST, boardOf, ONCE, type PanelName, WITH } from "../casino/boards";
import { Before, Mark, resultText, Show } from "./betshow";
import { type CasinoProps, Chips, Clock, dollars, type Mate, sumText } from "./casinoparts";

/** What the main button says. */
const GOES: Record<PanelName, string> = {
  moneywheel: "Spin",
  dice: "Roll",
  baccarat: "Deal",
  craps: "Throw",
  race: "Run",
};
/** The fields in the order they lie on the cloth. */
const CLOTHS: Record<PanelName, readonly number[]> = {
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
}: CasinoProps & { table: BoardView<PanelName> }) {
  const { game, phase, left, of, chips, most, mine, ready, again, won, decided, result } = table;
  const { round, state, stays, thrower, seat } = table;
  const board = boardOf(game);
  const [choice, setChoice] = useState(0);
  const chip = chips[choice] ?? 1;
  const open = phase === "bet" && !ready;
  const sum = total(mine);
  const repeats = open && sum === 0 && again > 0 && again <= cash;

  const put = (field: number) => {
    if (!open || chip > cash) return;
    const there = mine.find(([f]) => f === field)?.[1] ?? 0;
    // On what pays a lot only small chips fit: then the biggest that does.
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
  // Where one of them throws, the others only say that they are ready.
  const goes = thrower === null || thrower === seat ? GOES[game] : "Ready";
  const wins = (decided > 0 && net > 0) || undefined;
  const slip = late && `Slip ${dollars(late)} on ${board.fields[lateField]?.label.split(",")[0]}`;
  return (
    <div className="cod-bets" data-board={game} data-shows={phase !== "bet" || undefined}>
      <Before table={table} />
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
        <div className="cod-betspots">
          {CLOTHS[game].map((n) => (
            <FieldButton key={n} {...{ n, table, mates, open, put }} />
          ))}
        </div>
      </div>
      <Clock left={left} of={of} />
      <p className="cod-casino-says" role="status" data-won={wins}>
        {says}
      </p>
      <Chips all={chips} on={choice} room={cash} keys={false} off={!open} choose={setChoice} />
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
  table: BoardView<PanelName>;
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
      data-own={own > 0 || undefined}
      disabled={!open || board.open?.(n, state) === false}
      aria-label={said.join(", ")}
      onClick={() => put(n)}
    >
      <Mark game={game} field={n} />
      <small>{hopes ?? pays}</small>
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
