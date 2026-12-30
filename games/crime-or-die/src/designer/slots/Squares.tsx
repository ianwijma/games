/** The card of a slot machine: nine tasks, and what each of them pays in dollars. */
import { type Kind, lineAt, madeOf, pictureOf, type Sign, taskOn } from "@games/wheels/slots";
import type { Level } from "../../casino/house";
import { type Bought, MACHINES } from "../../casino/slots";
import { dollars } from "../casinoparts";
import { partsOf } from "./words";

/** Dots across a small sign. Few, so it is made of big pixels. */
const DOTS = 22;

/** Small signs in a row. A dot is any sign. */
export function Signs({ kind, shows }: { kind: Kind; shows: readonly (Sign | null)[] }) {
  return (
    <i aria-hidden="true">
      {shows.map((sign, i) =>
        sign === null ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: they never move
          <em key={i} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: they never move
          <img key={i} src={pictureOf(kind, sign, DOTS)} alt="" />
        ),
      )}
    </i>
  );
}

/** What there is to win, before somebody bought a card. */
export function Prices({ kind, level, price }: { kind: Kind; level: Level; price: number }) {
  const { pays, line, full, jackpot } = MACHINES[level];
  const money = (parts: number) => dollars(partsOf(parts, price));
  return (
    <div className="cod-slot-prices">
      <p>
        <b>Nine tasks, nine turns.</b> In every turn you pull three times, and hold what you like.
      </p>
      <dl>
        <dt>A task</dt>
        <dd>
          {money(pays.easy)} to {money(pays.gold)}
        </dd>
        <dt>Three in a row</dt>
        <dd>+{money(line)}</dd>
        <dt>All nine</dt>
        <dd>+{money(full)}</dd>
        {jackpot && (
          <>
            <dt>
              <Signs kind={kind} shows={jackpot.shows} />
            </dt>
            <dd>Jackpot</dd>
          </>
        )}
      </dl>
    </div>
  );
}

export function Squares({
  kind,
  level,
  bought,
  ready,
  asked,
  lines,
  onTick,
}: {
  kind: Kind;
  level: Level;
  bought: Bought;
  /** The squares that can be ticked now. */
  ready: readonly number[];
  /** The one that the advice is about. */
  asked: number | null;
  /** Those of a line that was made just now. */
  lines: readonly number[];
  onTick: (square: number) => void;
}) {
  const rules = MACHINES[level];
  const { card, price } = bought;
  const line = lineAt(rules, card.at);
  return (
    <fieldset className="cod-slot-card" aria-label="Your card">
      {card.card.map((_, square) => {
        const task = taskOn(rules, card, square);
        const pays = dollars(partsOf(rules.pays[task.level], price));
        const done = card.ticked[square];
        const open = ready.includes(square);
        // One that is ready shows the line itself, so it is clear why: also where a joker lies.
        const made = open ? madeOf(rules, card, square) : null;
        const shows = made ? line.map((sign, i) => (made[i] === null ? null : sign)) : task.shows;
        const other = (sign: Sign | null, i: number) => sign !== null && sign !== line[i];
        const as = rules.signs[made?.find(other) ?? -1]?.name;
        return (
          <button
            key={task.id}
            type="button"
            data-level={task.level}
            data-state={done ? "done" : open ? "ready" : "open"}
            data-asked={asked === square || undefined}
            data-line={lines.includes(square) || undefined}
            aria-disabled={!open}
            aria-label={`${task.says}, ${pays}${
              done
                ? ", done"
                : open
                  ? `, on the line now${as ? `, with a joker as ${as}` : ""}`
                  : ""
            }`}
            onClick={() => open && onTick(square)}
          >
            <Signs kind={kind} shows={shows} />
            <span>{task.says}</span>
            <b>{done ? "✓" : pays}</b>
          </button>
        );
      })}
    </fieldset>
  );
}
