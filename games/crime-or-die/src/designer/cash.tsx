/** What they have on them, and what the team has in the bank. */
import type { CSSProperties } from "react";
import type { DayNow } from "../play/daynow";
import type { World } from "../play/world";
import { EYE } from "./heat";
import { Key } from "./ownkeys";

/** What the team has in the bank of what it needs, and behind that what this player still has on them. */
function Quota({ cash, day: { banked, quota } }: { cash: number; day: DayNow }) {
  const part = (n: number) => `${Math.min(100, (n / Math.max(1, quota)) * 100)}%`;
  const made = banked >= quota;
  return (
    <span className="cod-quota" data-made={made || undefined}>
      <small>
        {made ? "Made" : "Bank"} <b>{banked.toLocaleString("en")}</b> / {quota.toLocaleString("en")}
      </small>
      <i>
        <i style={{ width: part(banked + cash) }} />
        <i style={{ width: part(banked) }} />
      </i>
    </span>
  );
}

export function Cash({
  cash,
  loaded,
  drops,
  day,
}: {
  cash: number;
  /** That is so much that others see it. */
  loaded: boolean;
  /** They have a keyboard, and can put it down here with a key. */
  drops: boolean;
  /** Null: they roam free. */
  day: DayNow | null;
}) {
  const banked = day
    ? `, $${day.banked.toLocaleString("en")} of $${day.quota.toLocaleString("en")} in the bank`
    : "";
  return (
    <output
      className="cod-cash"
      data-quota={day !== null || undefined}
      data-long={cash >= 100_000 || undefined}
      data-shows={loaded || undefined}
      aria-label={`$${cash.toLocaleString("en")} on you${loaded ? ", and everybody sees it" : ""}${banked}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 2.5h8l-1.6 4.2c4 1.7 6.6 5.6 6.6 9.4 0 3.7-3.2 5.4-9 5.4s-9-1.7-9-5.4c0-3.8 2.6-7.7 6.6-9.4z" />
        <text x="12" y="18.2">
          $
        </text>
      </svg>
      <b>${cash.toLocaleString("en")}</b>
      {drops && <Key does="drop" title="Drop your bag" />}
      {loaded && (
        <svg className="cod-eye" viewBox="0 0 24 24" aria-hidden="true">
          <path fillRule="evenodd" d={EYE} />
        </svg>
      )}
      {day && <Quota cash={cash} day={day} />}
    </output>
  );
}

/** How many times as much the next thing pays, and which part of the time for it is left. Null: no combo now. */
export function Combo({ combo }: { combo: World["combo"] }) {
  if (!combo) return null;
  return (
    <b
      className="cod-combo"
      // Another number is another badge, so it jumps again.
      key={combo.times}
      style={{ "--left": `${Math.round(combo.part * 100)}%` } as CSSProperties}
    >
      <span className="cod-hidden">Combo </span>×{combo.times}
    </b>
  );
}
