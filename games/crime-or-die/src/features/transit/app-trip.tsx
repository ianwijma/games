/**
 * Transit on the phone: what to take to a place, a friend or a spot of your own, and where to walk (rows 281 to 283).
 * Under the minimap it says the one thing to do now.
 */
import { useState } from "react";
import { clock, Legs } from "../../designer/legs";
import type { Going, Leads } from "../../designer/navigate";
import { PlaceList } from "../../designer/placelist";
import { titleOf } from "../../map/board";
import type { Ride } from "../../map/journey";
import type { Guide } from "../../play/guide";
import { farText } from "../../play/placewords";
import type { World } from "../../play/world";
import { LIVERY } from "../../traffic/ferries";
import { lineColour } from "../../traffic/linecolours";
import type { Transit } from "./rules-plan";

/** The line of a ride: what is on its front, and its colour on the map. */
function lineOf(world: World, ride: Ride): { name: string; colour?: string } {
  const { lines = [] } = world.flow.city.islands[ride.island]?.transit ?? {};
  const line = lines[ride.line];
  if (!line) return { name: ride.title, colour: `rgb(${LIVERY.join(" ")})` };
  return { name: titleOf(line), colour: `rgb(${lineColour(line, lines).join(" ")})` };
}

/** What there is to say under the minimap while Transit leads them. */
export function sayTransit(world: World, transit: Transit, guide: Guide): Going | null {
  const { goal, step, journey, at } = transit;
  if (!goal) return null;
  const say = (title: string, about: string, colour?: string): Going => {
    return { by: "transit", title, about, end: null, ...(colour ? { colour } : {}) };
  };
  const walk = journey?.legs[at];
  /** In a station there are no streets yet. */
  const inside = Boolean(world.travels?.now);
  const out = walk?.kind === "walk" && walk.from.exit ? `Out by exit ${walk.from.exit}` : "Go out";
  switch (step.do) {
    case "walk": {
      const to = step.exit ? `To ${step.to}, exit ${step.exit}` : `To ${step.to}`;
      return say(inside ? out : farText(guide.metres), to);
    }
    case "wait": {
      const { name, colour } = lineOf(world, step.ride);
      if (step.over) return say("On the other side", `${name} to ${step.towards}`, colour);
      const title = step.seconds === 0 ? `Get on ${name}` : `${name} in ${clock(step.seconds)}`;
      return say(title, `To ${step.towards}`, colour);
    }
    case "platform": {
      const { name, colour } = lineOf(world, step.ride);
      return say("Go to the platform", `${name} to ${step.towards}`, colour);
    }
    case "ride": {
      const { colour } = lineOf(world, step.ride);
      const { stops, ride } = step;
      const when = ["Get off here", "Off at the next stop"][stops] ?? `Off in ${stops} stops`;
      return say(when, ride.to.name, colour);
    }
    case "board": {
      const { name, colour } = lineOf(world, step.ride);
      const when = clock(step.seconds);
      if (step.here) return say("Go on board", `Leaves in ${when}`, colour);
      return say(`${name} in ${when}`, `To ${step.ride.towards}`, colour);
    }
    case "sail": {
      const { colour } = lineOf(world, step.ride);
      const title = step.seconds === 0 ? "Get off here" : `There in ${clock(step.seconds)}`;
      return say(title, step.ride.to.name, colour);
    }
    case "off":
      return say("Off at the next stop", step.at);
    case "last":
      return say(inside ? out : farText(guide.metres), goal.name);
    default:
      return say("No way there", goal.name);
  }
}

export function TransitApp({
  world,
  leads: { transit, going, go, stop },
  openMap,
}: {
  world: World;
  leads: Leads;
  openMap: () => void;
}) {
  const [sorry, setSorry] = useState<string | null>(null);
  const { goal, journey, at } = transit;
  if (goal) {
    const rides = journey?.legs.some((l) => l.kind === "ride");
    return (
      <>
        <div className="cod-under-way" style={going?.colour ? { borderColor: going.colour } : {}}>
          <p>
            <small>To {goal.name}</small>
            <b>{going?.title ?? "One moment"}</b>
            <span>{going?.about}</span>
          </p>
          <button type="button" onClick={stop}>
            Stop
          </button>
        </div>
        {journey && (
          <>
            <p className="cod-app-note">
              {rides
                ? `${clock(journey.seconds)} in all${
                    journey.onFoot === null ? "" : `, ${clock(journey.onFoot)} on foot`
                  }`
                : "Walking is quicker than anything that drives there."}
            </p>
            <Legs
              journey={journey}
              islands={world.flow.city.islands}
              at={at}
              end={goal.name}
              onLeg={openMap}
            />
          </>
        )}
        <button type="button" className="cod-pick-spot" onClick={openMap}>
          See it on the map
        </button>
      </>
    );
  }
  return (
    <>
      <p className="cod-app-note">Pick where to go. It says what to take, and where to get off.</p>
      <button type="button" className="cod-pick-spot" onClick={openMap}>
        Pick a spot on the map
      </button>
      {sorry && (
        <p className="cod-app-note" role="status">
          {sorry}
        </p>
      )}
      <PlaceList
        world={world}
        pick={(p, where) => {
          const spot = where();
          if (spot) go("transit", { name: p.name, ...spot });
          else setSorry(`${p.name} is not in this city`);
        }}
      />
    </>
  );
}
