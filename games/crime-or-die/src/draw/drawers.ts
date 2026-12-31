/**
 * What is drawn while somebody plays, one drawer for each thing. **Written by hand, in the order in which it is drawn:** where two
 * things are just as high, you see the first one. Nothing adds itself when its file loads.
 *
 * `play.ts` walks this list twice: `street` in `drawPlay`, and `below` in `drawBelow`. One list is enough for both: in the metro
 * things are drawn in the same order as on the street, only fewer of them.
 *
 * **The order is only about what you see on top.** No drawer here needs what one before it did: each puts back what it switches on in a
 * layer, and what it remembers is its own. Keep it like that. When one does need another, say so at both.
 *
 * Who adds a drawer puts something of it in the world `everything` of `testworlds.ts`, and in `metro` when it has a `below`.
 * `frames.test.ts` is red without it, because then nobody would see that it changes places. What a drawer is and gets: `part.ts`.
 */
import { drawFinds, drawPools, drawShells, drawShots } from "./arms";
import { drawJets, drawTreeFires } from "./brigade";
import { drawHoses } from "./burning";
import { drawDealers } from "./dealers";
import { drawEffects } from "./effects";
import { drawDeepHalls, drawHighHalls, drawRaiders } from "./halls";
import { drawGivers, drawHits, drawJob, drawTill, drawWanted } from "./jobs";
import { drawChopper, drawLasers, drawStrip } from "./law";
import { drawLoose, drawTrailers } from "./loose";
import { drawMess } from "./mess";
import { drawMe, drawMyself } from "./myself";
import { drawOthers } from "./others";
import type { Drawer, Drawing } from "./part";
import { drawRace } from "./races";
import { drawWaterDoors } from "./waterdoor";

const mess = ({ life, world, clock }: Drawing) =>
  drawMess(life, world.flow, world.mess, clock, world.hero.h);
const effects = ({ life, world }: Drawing) => drawEffects(life, world);
const finds = ({ life, world, clock }: Drawing) => drawFinds(life, world.flow, world, clock);
const pools = ({ life, world, clock }: Drawing) => drawPools(life, world.flow, world, clock);
const shells = ({ life, world, clock }: Drawing) => drawShells(life, world.flow, world, clock);
const shots = ({ life, world }: Drawing) => drawShots(life, world.flow, world);
/** What lies and flies in a station is only drawn for who is in one: in a train there is none around them. */
const inHall = (draw: (at: Drawing) => void) => (at: Drawing) => {
  if (at.world.hall) draw(at);
};

export const DRAWERS: readonly Drawer[] = [
  { street: mess, below: mess },
  { street: ({ life, world, clock }) => drawDealers(life, world, clock) },
  { street: ({ life, world, clock }) => drawWaterDoors(life, world, clock) },
  { street: ({ life, world, clock }) => drawJob(life, world, clock) },
  { street: ({ life, world, clock }) => drawGivers(life, world, clock) },
  { street: ({ life, world, clock }) => drawWanted(life, world, clock) },
  { street: ({ life, world, clock }) => drawHits(life, world, clock) },
  { street: ({ life, world, clock }) => drawRace(life, world, clock) },
  { street: ({ life, world, others, clock }) => drawLoose(life, others, world, clock) },
  { street: ({ life, world, clock }) => drawTreeFires(life, world, clock) },
  { street: ({ life, world, clock }) => drawJets(life, world, clock) },
  { street: ({ life, world, clock }) => drawTrailers(life, world, clock) },
  { street: effects, below: effects },
  {
    street: ({ life, world, clock }) => drawHighHalls(life, world, clock),
    below: ({ life, world, clock }) => drawDeepHalls(life, world, clock),
  },
  { below: ({ life, world, clock }) => drawRaiders(life, world, clock) },
  { street: finds, below: inHall(finds) },
  { street: pools, below: inHall(pools) },
  {
    street: ({ life, world, clock }) =>
      drawHoses(life, world.flow, world.town.hosesFor(world), clock),
  },
  { street: ({ life, world, clock }) => drawTill(life, world, clock) },
  {
    street: ({ life, world, clock }) => {
      for (const o of world.town.strips) drawStrip(life, o, clock);
    },
  },
  { street: ({ life, world, clock }) => drawLasers(life, world, clock) },
  {
    street: ({ life, world, clock }) => {
      if (world.town.flying && !world.away) drawChopper(life, world.town.flying, clock);
    },
  },
  { street: shells, below: inHall(shells) },
  { street: shots, below: inHall(shots) },
  {
    street: ({ life, world, others, clock }) => drawMe(life, others, world, clock),
    below: ({ life, world, clock }) => drawMyself(life, world, clock),
  },
  // On the street they are the last as well, but there `CityView.enliven` in `view.ts` calls `drawOthers` itself, right after
  // `drawPlay`. Who gives this one a `street` takes that line out in the same change, or they are drawn twice.
  { below: ({ life, world, others, clock }) => drawOthers(life, others, world, clock) },
];
