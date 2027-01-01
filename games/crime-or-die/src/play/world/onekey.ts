/**
 * What the one key does first, when there is more than one thing for it. **The order is what counts here:** each line asks one thing that they can
 * do, and the first that did something ends it. So a feature that wants the key gets its name in here, at the place where it belongs. What each
 * of them does: in that feature. No screen.
 */
import type { Choice } from "../../features/transit/types";
import { carOf } from "../guest";
import type { World } from "../world";

/**
 * What stands at their stop, when they want that more than what they can get into. On a platform they always do. But a car
 * right beside them comes before a bus that stands a few steps away.
 */
export function boards(me: World): Choice | null {
  const [first] = me.choices();
  const door = first?.bus ? me.within() : null;
  return first && (!door || door.line) ? first : null;
}

/**
 * Out of what they are in. Otherwise what they want most here (row 340): the bag beside them, the tram or the train at
 * their platform, the car next to them, or a crane.
 */
export function usesKey(me: World): boolean {
  if (me.held) return false;
  if (me.hideout.climbsOut()) return true;
  // On a low deck they get with a key of its own: this one is for its wheel.
  const climbs = me.ladder()?.low === false && me.climbAboard();
  if (me.getUpFromTable() || me.usesWaterDoor() || climbs) return true;
  if (me.pullsOpen() || me.jumpsOver()) return true;
  if (me.leave() || me.pickUp()) return true;
  // Down again goes with another key.
  if ((me.job?.can !== "put" && me.handles()) || me.openGate()) return true;
  if (me.loadsUp()) return true;
  if (me.reads() || me.talks()) return true;
  const line = me.boards();
  line?.act();
  if (line !== null || me.getIn() || me.workCrane() || me.play()) return true;
  return me.hideout.climbsIn();
}
/** Out of the car they sit in, or down from the crane. */
export function leave(me: World): boolean {
  const { hero, machines } = me;
  if (me.held) return false;
  if (!machines.run) return carOf(hero) !== null && me.getOut();
  machines.stop();
  return true;
}
