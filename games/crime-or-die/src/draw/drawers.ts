/**
 * What is drawn while somebody plays, one drawer for each thing. **Written by hand, in the order in which it is drawn:** where two
 * things are just as high, you see the first one. Nothing adds itself when its file loads.
 *
 * `play.ts` walks this list in three ways: `street` in `drawPlay`, `below` in `drawBelow`, and `peek` in `drawPeek`. One list is enough
 * for all: in the metro things are drawn in the same order as on the street, only fewer of them.
 *
 * - **First what belongs to the place:** the rooms of a shop and what is broken in a front, the water with its oil, and a pier. All else
 *   lies, stands and drives on that. The rooms are the very first, because they say how high the floor is: whoever comes after them in a
 *   shop stands on it.
 * - **The other players are the last.** What hangs over them, such as a cross or an arrow, comes after everybody's cars and fire.
 *
 * **But for that floor the order is only about what you see on top.** No other drawer needs what one before it did: each puts back what
 * it switches on in a layer, and what it remembers is its own. Keep it like that. When one does need another, say so at both.
 *
 * Who adds a drawer puts something of it in the world `everything`, `quay` or `den` of `testworlds.ts`, in `metro` when it has a `below`, and
 * in the view `peek` when it has a `peek`. With each of its two neighbours it has to be in one picture, which may be another one for each:
 * `frames.test.ts` is red without it, because then nobody would see that they change places. What a drawer is and gets: `part.ts`.
 */
import { HOLDUPS } from "../features/holdups/draw";
import { RACES } from "../features/races/draw";
import { drawFinds, drawPools, drawShells, drawShots } from "./arms";
import { drawJets, drawTreeFires } from "./brigade";
import { drawHoses } from "./burning";
import { drawDealers } from "./dealers";
import { drawEffects } from "./effects";
import { drawBites, drawFronts } from "./fronts";
import { drawDeepHalls, drawHighHalls, drawRaiders } from "./halls";
import { drawHits } from "./hitlist";
import { drawKept, drawRooms, drawWayOut } from "./indoors";
import { drawGivers, drawJob } from "./jobs";
import { drawChopper, drawLasers, drawStrip } from "./law";
import { drawLoose, drawTrailers } from "./loose";
import { drawMess } from "./mess";
import { drawMe, drawMyself } from "./myself";
import { drawOthers } from "./others";
import type { Drawer, Drawing, Street } from "./part";
import { drawRafts, drawStumps, holesIn } from "./piers";
import { drawOil, drawOilFire } from "./spill";
import { drawWanted } from "./wanted";
import { drawWaterDoors } from "./waterdoor";

const oil = ({ life, world, view, clock }: Street) => {
  const { spills } = world.town;
  drawOil(life, spills, view);
  drawOilFire(life, spills, view, clock);
};
const stumps = ({ life, world, view, clock }: Street) => {
  const { ground, rafts } = world.town;
  const { torn } = ground;
  if (torn) drawStumps(life, torn, holesIn(torn, view), clock, rafts.floated);
};
const mess = ({ life, world, clock }: Drawing) =>
  drawMess(life, world.flow, world.mess, clock, world.hero.h);
const effects = ({ life, world }: Drawing) => drawEffects(life, world);
const finds = ({ life, world, clock }: Drawing) => drawFinds(life, world.flow, world, clock);
const pools = ({ life, world, clock }: Drawing) => drawPools(life, world.flow, world, clock);
const shells = ({ life, world, clock }: Drawing) => drawShells(life, world.flow, world, clock);
const shots = ({ life, world }: Drawing) => drawShots(life, world.flow, world);
const others = ({ life, world, others: all, clock }: Drawing) =>
  drawOthers(life, all, world, clock);
/** What lies and flies in a station is only drawn for who is in one: in a train there is none around them. */
const inHall = (draw: (at: Drawing) => void) => (at: Drawing) => {
  if (at.world.hall) draw(at);
};

/** The names are only for the test that has this order written out. */
export const NAMED = {
  rooms: { street: drawRooms, peek: drawRooms },
  kept: { street: drawKept },
  wayOut: { street: drawWayOut },
  fronts: { street: drawFronts },
  bites: { street: drawBites },
  spray: {
    street: ({ life, world, camera, passed, spray }) => {
      if (passed > 0) spray.draw(life.solids, world.town, camera, passed);
    },
  },
  oil: { street: oil },
  stumps: { street: stumps },
  rafts: { street: ({ life, world, view }) => drawRafts(life, world.town.rafts, view) },
  mess: { street: mess, below: mess },
  dealers: { street: ({ life, world, clock }) => drawDealers(life, world, clock) },
  waterDoors: { street: ({ life, world, clock }) => drawWaterDoors(life, world, clock) },
  job: { street: ({ life, world, clock }) => drawJob(life, world, clock) },
  givers: { street: ({ life, world, clock }) => drawGivers(life, world, clock) },
  wanted: { street: ({ life, world, clock }) => drawWanted(life, world, clock) },
  hits: { street: ({ life, world, clock }) => drawHits(life, world, clock) },
  races: RACES,
  loose: { street: ({ life, world, others, clock }) => drawLoose(life, others, world, clock) },
  treeFires: { street: ({ life, world, clock }) => drawTreeFires(life, world, clock) },
  jets: { street: ({ life, world, clock }) => drawJets(life, world, clock) },
  trailers: { street: ({ life, world, clock }) => drawTrailers(life, world, clock) },
  effects: { street: effects, below: effects },
  halls: {
    street: ({ life, world, clock }) => drawHighHalls(life, world, clock),
    below: ({ life, world, clock }) => drawDeepHalls(life, world, clock),
  },
  raiders: { below: ({ life, world, clock }) => drawRaiders(life, world, clock) },
  finds: { street: finds, below: inHall(finds) },
  pools: { street: pools, below: inHall(pools) },
  hoses: {
    street: ({ life, world, clock }) =>
      drawHoses(life, world.flow, world.town.hosesFor(world), clock),
  },
  till: HOLDUPS,
  strips: {
    street: ({ life, world, clock }) => {
      for (const o of world.town.strips) drawStrip(life, o, clock);
    },
  },
  lasers: { street: ({ life, world, clock }) => drawLasers(life, world, clock) },
  chopper: {
    street: ({ life, world, clock }) => {
      if (world.town.flying && !world.away) drawChopper(life, world.town.flying, clock);
    },
  },
  shells: { street: shells, below: inHall(shells) },
  shots: { street: shots, below: inHall(shots) },
  me: {
    street: ({ life, world, others, clock }) => drawMe(life, others, world, clock),
    below: ({ life, world, clock }) => drawMyself(life, world, clock),
  },
  others: { street: others, below: others },
} satisfies Record<string, Drawer>;

export const DRAWERS: readonly Drawer[] = Object.values(NAMED);
