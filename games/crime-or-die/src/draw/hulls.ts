/**
 * The boats that draw themselves, by the name of their vehicle. Written by hand: nothing adds itself when its file loads. What one is:
 * `hullpart.ts`. A feature has its own in `draw.ts` of its folder.
 *
 * It is asked in every picture, for each loose boat and for each container ship far away. So it is a look-up and no walk along a list.
 * Whatever is not in here is drawn as every vehicle.
 */
import { SHIPS } from "../features/ships/draw";
import { SHIP } from "../play/vessel";
import type { HullPart } from "./hullpart";

const HULLS: ReadonlyMap<string, HullPart> = new Map([[SHIP.name as string, SHIPS]]);

export const hullOf = (name: string): HullPart | undefined => HULLS.get(name);
