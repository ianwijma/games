/** The screen in the settings with how somebody steers (rows 21 and 52): only for what this device has. */
import { useState } from "react";
import { walkWord } from "./ownkeys";
import { HOWS, type How, type SteersWith, useSteers } from "./steering";

const NAMES: Record<How, string> = { points: "Point the way", turns: "Turn the wheel" };
const has = (pointer: "coarse" | "fine") => window.matchMedia(`(any-pointer: ${pointer})`).matches;

function Choice({
  what,
  name,
  says,
}: {
  what: SteersWith;
  name: string;
  says: Record<How, string>;
}) {
  const [now, set] = useSteers(what);
  return (
    <div className="cod-steers">
      <fieldset className="cod-sizes">
        <legend>{name}</legend>
        {HOWS.map((how) => (
          <label key={how}>
            <input
              type="radio"
              name={`cod-steers-${what}`}
              checked={now === how}
              onChange={() => set(how)}
            />
            {NAMES[how]}
          </label>
        ))}
      </fieldset>
      <p role="status">{says[now]}</p>
    </div>
  );
}

export function SteeringApp() {
  // A laptop with a touch screen has both.
  const [touch] = useState(() => has("coarse"));
  const [keys] = useState(() => has("fine"));
  const pedals = "Left and right turn the wheel. Up is the gas, down is the brake";
  return (
    <>
      {touch && (
        <Choice
          what="thumb"
          name="With your thumb"
          says={{
            points: "Push where the car should go. The further you push, the faster it goes",
            turns: pedals,
          }}
        />
      )}
      {(keys || !touch) && (
        <Choice
          what="keys"
          name="With keys"
          says={{ points: `${walkWord()}: press where the car should go`, turns: pedals }}
        />
      )}
      <p className="cod-app-note">For a controller you find this in Settings, under Controller.</p>
    </>
  );
}
