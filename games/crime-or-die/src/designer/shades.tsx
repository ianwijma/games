/** At the till with something to wear: which colour it has to be (feedback 270). It takes the place of the list of goods. */
import type { CSSProperties } from "react";
import { type Fitting, SHADES } from "../shops/wear";
import { keyOf } from "./flick";

export function Shades({
  fitting: { name, price, worn, now, own },
  funds,
  keys,
  pick,
  back,
}: {
  fitting: Fitting;
  /** What they can pay with. */
  funds: number;
  /** They have a keyboard, so every colour shows its number. */
  keys: boolean;
  pick: (shade: number) => void;
  back: () => void;
}) {
  return (
    <ul className="cod-play-goods" data-fit aria-label={`Which colour for: ${name}`}>
      <li data-head>
        <strong>{name}</strong>
        <span>Pick a colour for your {worn === "top" ? "top" : "pants"}</span>
        <b>${price.toLocaleString("en")}</b>
      </li>
      {SHADES.map((shade, i) => {
        const colour = `rgb(${(shade.rgb ?? own).join(" ")})`;
        return (
          <li key={shade.name}>
            <button
              type="button"
              disabled={i === now || price > funds}
              data-now={i === now || undefined}
              style={{ "--shade": colour } as CSSProperties}
              onClick={() => pick(i)}
            >
              <i aria-hidden="true" />
              <span>{i === now ? "On you" : shade.name}</span>
              {keys && keyOf(i) && <kbd>{keyOf(i)}</kbd>}
            </button>
          </li>
        );
      })}
      <li data-back>
        <button type="button" onClick={back}>
          {keys && <kbd>Esc</kbd>} Back
        </button>
      </li>
    </ul>
  );
}
