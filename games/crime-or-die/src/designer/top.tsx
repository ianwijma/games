/**
 * The top of the screen while somebody plays, as drawn in `mockups/screen-hud-driving.webp`: cash and health on the
 * left, the minimap, the clock and the police lights on the right. The clock is a phone, and opens the phone (row 139).
 */
import type { ReactNode } from "react";
import type { Squares } from "../draw/squares";
import type { DayNow } from "../play/daynow";
import type { Guide, Waypoint } from "../play/guide";
import type { Law } from "../play/law";
import type { World } from "../play/world";
import { Cash, Combo } from "./cash";
import { Heat, Sight } from "./heat";
import { HudLine, type Line } from "./line";
import { Minimap } from "./minimap";
import type { Going } from "./navigate";
import { Key } from "./ownkeys";
import { GoingTo, PhoneClock } from "./phoneclock";

export function Top({
  world,
  squares,
  cash,
  loaded,
  combo,
  drops,
  day,
  law,
  hour,
  health,
  line,
  radio,
  hint,
  news,
  guide,
  waypoint,
  going,
  open,
  openMap,
  openGuide,
  keys,
}: {
  world: World;
  squares: Squares;
  cash: number;
  /** That is so much that others see it. */
  loaded: boolean;
  /** How many times as much the next thing pays, and which part of the time for it is left. Null: no combo now. */
  combo: World["combo"];
  /** They have a keyboard, and can put it down here with a key. */
  drops: boolean;
  /** Null: they roam free. */
  day: DayNow | null;
  /** How many of the police lights are on, whether they see them, and for how long they still know this car and this face. */
  law: Pick<Law, "heat" | "seen" | "known" | "looks" | "circle" | "hides">;
  hour: number;
  /** The bar with health and armour. */
  health: ReactNode;
  /** On foot there is nothing to say. */
  line: Line | null;
  /** The radio of that car, below it, and what somebody who is new is told now. */
  radio: ReactNode;
  hint: ReactNode;
  /** How many new things there are on the phone. It shakes for every one that comes in. */
  news: number;
  /** Where the phone leads them, and what there is to say about it. */
  guide: Guide | null;
  /** Their own pin on the maps. */
  waypoint: Waypoint | null;
  going: Going | null;
  /** Takes the phone out of their pocket, and that with the map or with what leads them on it. */
  open: () => void;
  openMap: () => void;
  openGuide: (app: Going["by"]) => void;
  keys: boolean;
}) {
  return (
    <header className="cod-hud">
      <div className="cod-hud-own">
        <Cash {...{ cash, loaded, drops, day }} />
        <Combo combo={combo} />
        {health}
        <HudLine line={line} />
        {radio}
        {hint}
      </div>
      <div className="cod-hud-city">
        <button
          type="button"
          className="cod-minimap"
          aria-label="Map of the streets around you. Opens the big map"
          onClick={openMap}
        >
          <Minimap {...{ world, squares, guide, waypoint }} banks={day !== null} />
          {keys && <Key does="map" />}
        </button>
        <PhoneClock {...{ day, hour, news, open, keys }} />
        <Heat law={law} />
        <Sight law={law} />
        <GoingTo {...{ going, openGuide }} />
      </div>
    </header>
  );
}
