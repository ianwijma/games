/** The screen in the settings with how good the picture is (feedback 276). Only for whoever plays on a computer. */
import { type CSSProperties, useId } from "react";
import { setComfort, useComfort } from "./comfort";

/** In the order of `DETAILS`. */
const STEPS = [
  ["Low", "Bigger pixels. For a computer that has a hard time"],
  ["Normal", "How the game is meant to look"],
  ["High", "Parked cars get all their parts, and the streets are ready before you get there"],
  ["Highest", "All of that with fine pixels. It asks the most of your computer"],
] as const;

/** Whether they get to pick: a phone needs all it has for the game itself. */
export const picksDetail = () => !window.matchMedia("(pointer: coarse)").matches;

export function GraphicsApp() {
  const { detail } = useComfort();
  const id = useId();
  const [name, about] = STEPS[detail] ?? STEPS[1];
  const last = STEPS.length - 1;
  return (
    <div className="cod-steers">
      <div className="cod-slider">
        <label htmlFor={id}>Quality</label>
        <output htmlFor={id}>{name}</output>
        <input
          id={id}
          type="range"
          min={0}
          max={last}
          step={1}
          value={detail}
          aria-valuetext={name}
          aria-describedby={`${id}-about`}
          style={{ "--part": `${(detail / last) * 100}%` } as CSSProperties}
          onChange={(e) => setComfort({ detail: Number(e.target.value) })}
        />
      </div>
      <p id={`${id}-about`} role="status">
        {about}
      </p>
    </div>
  );
}
