/**
 * The page of a player for tests: the real one, `page.ts`, but for the drawing, because that needs a graphics card. It gets the head of a
 * round and what came in, as from the runtime.
 */
import { Slices } from "../draw/slices";
import { defaults } from "../map/settings";
import { game } from "./game";
import type { Head } from "./head";
import { type Frame, RoomPage } from "./page";
import { Tempo } from "./tempo";
import { twoHomes } from "./testday";
import { quiet } from "./testnear";
import { Page } from "./testroom";
import { packNear, packSeats, type TownEvent } from "./wire";

/** The page of Ann, in the small city with two safehouses. `inside`: she is in the city already. */
export function opens(inside = true) {
  const city = twoHomes();
  const own = new Page("ann", city);
  if (inside) own.hears(100, 100, packNear(quiet({ x: 3, y: 4 })).text, packSeats([null]), []);
  const canvas = { clientWidth: 800, clientHeight: 400 };
  const view = {
    ...{
      look: { ...defaults() } as Record<string, unknown>,
      camera: { height: 45 },
      canvas,
      flashes: true,
    },
    city,
  };
  const page: RoomPage = Object.assign(Object.create(RoomPage.prototype), {
    ...{ view, mirror: own.mirror, world: own.world, tempo: new Tempo(), mates: new Map() },
    ...{ nr: 1, day: null, asks: false, said: false, lastTick: -1, later: 0, me: "ann" },
    ...{ settings: { ...defaults(), weather: "fog" }, known: null, past: null },
    ...{ onNews: null, drawn: Number.NaN, comes: new Slices(), readied: null },
  });
  const head: Head = game.setup({
    players: [
      { id: "ann", name: "Ann" },
      { id: "bo", name: "Bo" },
    ],
    config: game.defaultConfig,
    random: { int: () => 0 } as never,
    round: 1,
  });
  Object.assign(head, { code: city.code, map: "?seed=h", start: 100, since: 0 });
  const { mirror } = own;
  const hears = (more: Partial<Head> = {}, frame: Partial<Frame> = {}) => {
    Object.assign(head, more);
    const table = { game: head, seats: ["ann", "bo"], worldEpoch: 7 };
    const none = { latest: null, events: [], near: [], restored: false };
    page.hear({ game: table, ...none, ...frame } as unknown as Frame);
  };
  const says = (event: TownEvent, tick = 5) => hears({}, { events: [{ event, tick }] as never });
  return { page, mirror, view, head, city, hears, says, me: own.world };
}
