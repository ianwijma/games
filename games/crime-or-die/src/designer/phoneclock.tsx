/** The phone in their pocket: a clock that opens it, and below it where the phone leads them. */
import type { DayNow } from "../play/daynow";
import { clockOf, countdown } from "./clock";
import type { Going } from "./navigate";
import { Key } from "./ownkeys";
import { APP_ICONS, News } from "./phone";

/** Seconds left from which on the clock warns. */
const LATE = 120;

export function PhoneClock({
  day,
  hour,
  news,
  open,
  keys,
}: {
  /** Null: they roam free. */
  day: DayNow | null;
  hour: number;
  /** How many new things there are on the phone. It shakes for every one that comes in. */
  news: number;
  open: () => void;
  keys: boolean;
}) {
  const clock = clockOf(hour);
  const counts = day !== null && day.left !== null;
  const time = counts ? countdown(day.left ?? 0) : clock;
  const late = counts && (day.left ?? 0) <= LATE;
  const waits = counts && day.waits === true;
  const says = waits
    ? `Day ${day.day} did not begin yet. It lasts ${time}`
    : counts
      ? `Day ${day.day}, ${time} left`
      : `It is ${clock}`;
  return (
    <button
      type="button"
      className="cod-clock"
      // Another number is another one, so it shakes again.
      key={news}
      data-news={news > 0 || undefined}
      data-late={late || undefined}
      data-waits={waits || undefined}
      aria-label={`Phone. ${says}${news > 0 ? `. ${news} new` : ""}`}
      onClick={open}
    >
      {counts && <small>{waits ? "Paused" : `Day ${day.day}`}</small>}
      <time>{time}</time>
      {keys && <Key does="apps" />}
      <News n={news} />
    </button>
  );
}

export function GoingTo({
  going,
  openGuide,
}: {
  going: Going | null;
  openGuide: (app: Going["by"]) => void;
}) {
  if (!going) return null;
  return (
    <button
      type="button"
      className="cod-going"
      data-end={going.end ?? undefined}
      style={going.colour && !going.end ? { borderColor: going.colour } : undefined}
      aria-label={`${going.title}. ${going.about}. Opens the app`}
      onClick={() => openGuide(going.by)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" style={{ fill: going.colour }}>
        {APP_ICONS[going.by]}
      </svg>
      <span>
        <b>{going.title}</b>
        <small>{going.about}</small>
      </span>
    </button>
  );
}
