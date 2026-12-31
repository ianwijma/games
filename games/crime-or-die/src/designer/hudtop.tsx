/**
 * What the top of the screen says at this moment. What it looks like is in `top.tsx`.
 *
 * It loads `hints.css` and `radio.css`, which come behind the sheets of the casino. So `play.tsx` has to import this one below
 * `hudparts.ts`, and above `ownapps.tsx`.
 */
import type { CityView } from "../draw/index";
import type { Squares } from "../draw/squares";
import { noLaw } from "../play/law";
import type { World } from "../play/world";
import { HintLine } from "./hints";
import type { Input } from "./input";
import { lineOf } from "./line";
import type { Leads } from "./navigate";
import { RadioButton, showsRadio } from "./radio";
import type { Seen } from "./seen";
import { Top } from "./top";
import { HealthBar, isAwake } from "./vitals";

/** Nobody is after them. */
const CALM = noLaw();

export function HudTop({
  seen,
  world,
  view,
  squares,
  leads,
  news,
  fingers,
  input: { listens },
  opens,
}: {
  /** Null before the first look at the game. */
  seen: Seen | null;
  world: World;
  view: CityView;
  squares: Squares;
  leads: Leads | null;
  /** How many new things there are on the phone. */
  news: number;
  fingers: boolean;
  input: Input;
  /** Takes the phone out, with this app. */
  opens: (app: string) => void;
}) {
  const { vitals } = seen ?? {};
  return (
    <Top
      world={world}
      squares={squares}
      cash={seen?.score ?? 0}
      loaded={seen?.loaded === true}
      combo={seen?.combo ?? null}
      drops={!fingers && seen?.actions.some((a) => a.place === "put down") === true}
      day={seen?.day ?? null}
      law={seen?.law ?? CALM}
      hour={seen?.hour ?? view.sky.hour}
      health={vitals && <HealthBar v={vitals} />}
      line={lineOf(seen, fingers)}
      radio={
        seen && isAwake(vitals) && showsRadio(seen.radio) ? (
          <RadioButton plays={seen.radio} keys={!fingers} turn={() => listens.current?.turn()} />
        ) : null
      }
      hint={
        seen?.hint &&
        // Not how to drive a car that goes down.
        !seen.sinking && (
          // Another one is another box, so it comes in again.
          <HintLine
            key={seen.hint}
            {...{ id: seen.hint, thumbs: fingers, quota: seen.day !== null }}
          />
        )
      }
      news={news}
      guide={leads?.guide ?? null}
      waypoint={leads?.waypoint ?? null}
      going={leads?.going ?? null}
      open={() => opens("apps")}
      openMap={() => opens("map")}
      openGuide={opens}
      keys={!fingers}
    />
  );
}
