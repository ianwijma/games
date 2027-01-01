/** In the back of a patrol car: what is on the screen then. What the screen says of the police before that is in `designer/law.tsx`. */
import { Key } from "../../designer/ownkeys";
import type { HudNow, HudPart } from "../../designer/part";

function Cuffed({ seen: { law }, world, fingers }: HudNow) {
  if (!law.cuffs || law.arrested) return null;
  return (
    <section className="cod-down cod-cuffed" aria-label="You are arrested">
      <p role="status">
        <strong>You are arrested</strong>
        <span>A friend can wreck this car before it is at the station</span>
      </p>
      <button type="button" onClick={() => world.giveUp()}>
        {!fingers && <Key does="leave" />} Skip the ride
      </button>
    </section>
  );
}
export const HANDCUFFS: HudPart = { id: "handcuffs", Show: Cuffed };
