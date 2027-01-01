/**
 * What is on the screen while somebody plays, one part for each thing. **Written by hand, in the order in which it is on the page:** a
 * screen reader reads it in that order, and what comes later lies on top. Nothing adds itself when its file loads.
 *
 * `play.tsx` walks it inside of `.cod-play`. **What stands around it is not in here:** the edge that turns red, the map with its thumb
 * stick, the top and the phone come before it, and the buttons at the bottom behind it. Those are there from the first moment, or need
 * more than a part gets. A part begins with the first look at the game, about a tenth of a second later.
 *
 * A part that has nothing to say gives null. It is in the list all the time, so it keeps what it remembers. What it gets is in `part.ts`.
 *
 * **What only a room has does not belong in here,** such as the line of a boat race: `Board.tsx` draws that beside `.cod-play` and not
 * in it. For those there are `room/lines.ts` and `room/boardparts.ts`.
 */
import { BURGLARY } from "../features/burglary/hud";
import { CASINO } from "../features/casino/hud";
import { HANDCUFFS } from "../features/police/hud";
import { Departures, NextStops } from "./departures";
import { Eyelids, HospitalBed, OnTheGround } from "./healthparts";
import { Police, Sinks } from "./lawparts";
import type { HudPart } from "./part";
import { CasinoTable, ForSale, WhichColour } from "./shopparts";
import { EnterSign, FoundThing, ShutDoor } from "./signs";

export const HUD: readonly HudPart[] = [
  { id: "eyelids", Show: Eyelids },
  { id: "sinks", Show: Sinks },
  { id: "police", Show: Police },
  HANDCUFFS,
  { id: "on the ground", Show: OnTheGround },
  { id: "hospital bed", Show: HospitalBed },
  { id: "enter sign", Show: EnterSign },
  { id: "shut door", Show: ShutDoor },
  CASINO,
  { id: "found thing", Show: FoundThing },
  BURGLARY,
  { id: "casino table", Show: CasinoTable },
  { id: "which colour", Show: WhichColour },
  { id: "for sale", Show: ForSale },
  { id: "next stops", Show: NextStops },
  { id: "departures", Show: Departures },
];
