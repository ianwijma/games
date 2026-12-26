/** The radio on the screen: the button in a car, its app on the phone, and how loud everything is. */
import { useId } from "react";
import type { Plays } from "../sound/dial";
import { mixer } from "../sound/mixer";
import { STATIONS } from "../sound/songs";
import { useLoud } from "./loud";
import { Key } from "./ownkeys";
import "./radio.css";

export const NOTE = (
  <path d="M8 4.500v10.300a3.700 3.700 0 1 0 2.200 3.400V8.700l8-1.900v6a3.700 3.700 0 1 0 2.200 3.400V2z" />
);
const nameOf = (station: number): string => STATIONS[station - 1]?.name ?? "Radio off";

/** In a car: which station it is on. A tap is the next one. */
export function RadioButton({
  plays: { station, own },
  keys,
  turn,
}: {
  plays: Plays;
  keys: boolean;
  turn: () => void;
}) {
  const what = nameOf(station);
  return (
    <button
      type="button"
      className="cod-radio"
      data-off={station === 0 || undefined}
      disabled={!own}
      aria-label={own ? `Radio: ${what}. Next station` : `Radio: ${what}. Who drives picks`}
      onClick={turn}
    >
      {keys && own && <Key does="radio" />}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {NOTE}
      </svg>
      <span>{what}</span>
    </button>
  );
}

/** All stations, to pick one by its name. */
export function RadioApp({
  plays: { station, sits, own },
  pick,
}: {
  plays: Plays;
  pick: (station: number) => void;
}) {
  const why = !sits
    ? "The radio is in the car. Get into one with a roof."
    : own
      ? null
      : "Who drives picks the station.";
  return (
    <>
      {why && <p className="cod-app-note">{why}</p>}
      <div className="cod-stations" role="radiogroup" aria-label="Station">
        {[{ id: "off", name: "Off", tune: "Only the engine" }, ...STATIONS].map((s, n) => (
          <label key={s.id} data-on={(sits && station === n) || undefined}>
            <input
              type="radio"
              name="cod-station"
              checked={sits && station === n}
              disabled={!own || !sits}
              onChange={() => pick(n)}
            />
            <strong>{s.name}</strong>
            <span>{s.tune}</span>
          </label>
        ))}
      </div>
    </>
  );
}

function Slider({
  name,
  value,
  set,
}: {
  name: string;
  value: number;
  set: (value: number) => void;
}) {
  const id = useId();
  const part = Math.round(value * 100);
  return (
    <div className="cod-slider">
      <label htmlFor={id}>{name}</label>
      <output htmlFor={id}>{part === 0 ? "Off" : `${part}%`}</output>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={part}
        style={{ "--part": `${part}%` } as React.CSSProperties}
        onChange={(e) => set(Number(e.target.value) / 100)}
        // So they hear how loud that is.
        onPointerUp={() => mixer.play("coin")}
      />
    </div>
  );
}
/** How loud, for everything and for the radio. */
export function Loudness() {
  const [{ all, radio }, set] = useLoud();
  return (
    <>
      <Slider name="How loud" value={all} set={(v) => set({ all: v })} />
      <Slider name="Radio in cars" value={radio} set={(v) => set({ radio: v })} />
    </>
  );
}
