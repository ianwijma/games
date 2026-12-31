/** How somebody goes down and wakes up, as parts of the screen. What they look like is in `vitals.tsx`. */
import type { HudNow } from "./hudnow";
import { Down, Eyes, InBed } from "./vitals";

export const Eyelids = ({ seen }: HudNow) => <Eyes v={seen.vitals} />;

export const OnTheGround = ({ seen, world, fingers }: HudNow) => (
  <Down v={seen.vitals} keys={!fingers} giveUp={() => world.giveUp()} />
);

export const HospitalBed = ({ seen, world, fingers }: HudNow) => (
  <InBed
    v={seen.vitals}
    keys={!fingers}
    getUp={() => world.getOutOfBed()}
    goOutside={() => world.discharge()}
  />
);
