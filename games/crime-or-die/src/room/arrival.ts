/**
 * What the first picture of somebody who comes into the city asks for, a bit at a time and before they are there. All of it is remembered by
 * who works it out, so nothing comes back from here. What every town needs, wherever they are: `play/ready.ts`. No screen.
 */
import { CLOSE } from "../play/nearby/close";
import type { Mirror } from "./mirror";

/** Metres round somebody in which the first picture looks for boats, at least: see `begin` in `features/boats/rules.ts`. */
const SEES = 150;
/** Small things that are worked out once for a town, or for a spot. Together they are longer than a picture. */
const FIRST: readonly ((town: Mirror, x: number, y: number) => unknown)[] = [
  ({ sea }) => sea.shelter,
  ({ systems }) => systems.jobs.givers,
  ({ waterDoors }) => waterDoors,
  ({ stands }, x, y) => stands.kerbsNear(x, y),
  ({ stands }, x, y) => stands.panelsNear(x, y),
];

export function* readiesAt(town: Mirror, x: number, y: number): Generator<void> {
  const { flow, stands } = town;
  yield* flow.rounds.workAt(x - SEES, y - SEES, x + SEES, y + SEES);
  // Who buys what you stole.
  yield* town.systems.dealers.finds();
  yield;
  for (const asks of FIRST) yield void asks(town, x, y);
  // The houses, and what is in their shops: through a door close by somebody sees all of that.
  for (const h of flow.finder.housesIn(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
    stands.wallsOf(h);
    yield;
    for (const u of stands.unitsOf(h)) yield void stands.roomIn(u);
  }
}
