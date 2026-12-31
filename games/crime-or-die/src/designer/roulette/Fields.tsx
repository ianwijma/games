/**
 * The fields of the cloth. On a phone a number is as narrow as a key of its keyboard, so it works like one: the field under your
 * finger stands big above it, you can still slide to another one, and the chip goes down when you let go. For a keyboard, a
 * controller and a screen reader every field is also a real button.
 */
import { FIELDS, signOf } from "@games/wheels";
import type { Cell } from "@games/wheels/table";
import { type CSSProperties, type PointerEvent, useState } from "react";
import type { BoardView, Stake } from "../../casino/boardview";
import { chipText } from "../cardlook";
import { dollars, type Mate } from "../casinoparts";
import { nameOf, on } from "./words";

/** So many pixels beside the cloth still count as the field there. */
const SLACK = 10;
/** So far above the finger the big one stands, and how wide it is at most. */
const [ABOVE, WIDE] = [66, 110] as const;

/** The field at this place, or the closest one when that is only a bit away. */
function fieldAt(cells: readonly Cell[], x: number, y: number): number | null {
  let best: { field: number; far: number } | null = null;
  for (const [field, { left, top, width, height }] of cells.entries()) {
    const far = Math.max(left - x, x - left - width, top - y, y - top - height, 0);
    if (far <= SLACK && (!best || far < best.far)) best = { field, far };
  }
  return best?.field ?? null;
}
const colourOf = (field: number) =>
  field <= 36 ? signOf(field) : { Red: "red", Black: "black" }[nameOf(field)];

export function Fields({
  cells,
  table,
  mates,
  shown,
  shows,
  came,
  open,
  over,
  nameAt,
  onOver,
  onPut,
}: {
  cells: readonly Cell[];
  table: BoardView;
  mates: readonly Mate[];
  /** Your own chips, also when the table did not hear of them yet. */
  shown: readonly Stake[];
  /** The camera is at the cloth. */
  shows: boolean;
  /** This number came out, and the chips are on their way. Null: they still lie there. */
  came: number | null;
  open: boolean;
  over: number | null;
  nameAt(seat: number): string;
  onOver(field: number | null): void;
  onPut(field: number): void;
}) {
  /** Where a finger is, or a mouse whose button is down. */
  const [finger, setFinger] = useState<{ x: number; y: number; wide: number } | null>(null);
  const place = (e: PointerEvent<HTMLElement>) => {
    const { left, top, width } = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top, wide: width };
  };
  const moves = (e: PointerEvent<HTMLElement>, down: boolean) => {
    const at = place(e);
    onOver(fieldAt(cells, at.x, at.y));
    if (down) setFinger(at);
  };
  const stops = () => {
    setFinger(null);
    onOver(null);
  };
  const colours = new Map(
    table.mates.map(([at, id]) => [at, mates.find((m) => m.id === id)?.colour ?? [196, 184, 212]]),
  );
  return (
    <fieldset
      className="cod-fields"
      aria-label="The table"
      hidden={!shows}
      data-open={open || undefined}
      onPointerDown={(e) => {
        if (!open || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        moves(e, true);
      }}
      onPointerMove={(e) =>
        open && (finger || e.pointerType === "mouse") && moves(e, finger !== null)
      }
      onPointerUp={(e) => {
        if (!finger) return;
        const at = place(e);
        const field = fieldAt(cells, at.x, at.y);
        stops();
        if (field !== null) onPut(field);
      }}
      onPointerCancel={stops}
      onPointerLeave={() => finger || onOver(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {cells.map(({ left, top, width, height, stack, others }, field) => {
        const much = on(shown, field);
        const there = table.others.filter(({ bets }) => bets.some(([f]) => f === field));
        const theirs = came === null ? there.slice(0, others.length) : [];
        const says = [
          `${FIELDS[field]?.says}`,
          ...(much > 0 ? [`${dollars(much)} of yours`] : []),
          ...there.map((o) => `${dollars(on(o.bets, field))} of ${nameAt(o.seat)}`),
        ];
        return (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a field is its number.
            key={field}
            type="button"
            aria-label={says.join(", ")}
            data-over={field === over || undefined}
            data-came={field === came || undefined}
            disabled={!open}
            style={{ left, top, width, height }}
            // From a keyboard or a controller. A finger is heard by all of them together.
            onClick={(e) => e.detail === 0 && onPut(field)}
          >
            {theirs.map((o, k) => {
              const at = others[k] as Cell["stack"];
              const colour = { "--own": `rgb(${colours.get(o.seat)?.join(" ")})` };
              return (
                <i
                  key={o.seat}
                  style={{ left: at.x - left, top: at.y - top, ...colour } as CSSProperties}
                >
                  {nameAt(o.seat).slice(0, 1).toUpperCase()}
                </i>
              );
            })}
            {came === null && much > 0 && (
              <b style={{ left: stack.x - left, top: stack.y - top }}>{chipText(much)}</b>
            )}
          </button>
        );
      })}
      {finger && over !== null && (
        <p
          className="cod-loupe"
          data-sign={colourOf(over)}
          aria-hidden="true"
          style={{
            left: Math.min(Math.max(finger.x, WIDE / 2), finger.wide - WIDE / 2),
            top: finger.y - ABOVE,
          }}
        >
          {nameOf(over)}
        </p>
      )}
    </fieldset>
  );
}
