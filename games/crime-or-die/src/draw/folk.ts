/**
 * What people look like from above: shoulders, a head with hair or a hat, and what they carry. Boxes, so
 * arms and legs really move and somebody who flies through the air turns over.
 *
 * Here is only which drawing is for which pose. The drawings are in `folk/`, and the poses in `folk/pose.ts`.
 */
import type { Look } from "../people/look";
import { figure } from "./folk/figure";
import { cower, kneel, seated } from "./folk/low";
import { asleep, onTable, sunbathes, tuckedIn } from "./folk/lying";
import { climb, flail, swims, tumble } from "./folk/moves";
import { WARD } from "./folk/parts";
import type { Pose } from "./folk/pose";
import type { Solids } from "./solids";

/** Draws one person. The spot and the direction come from the pose. */
export function drawPerson(s: Solids, l: Look, p: Pose) {
  if (p.state === "flail") flail(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.clock);
  else if (p.state === "lie" || p.state === "fly") tumble(s, l, p);
  else if (p.state === "kneel") kneel(s, l, p);
  else if (p.state === "cower") cower(s, l, p);
  else if (p.state === "climb") climb(s, l, p);
  else if (p.state === "swim") swims(s, l, p);
  else if (p.state === "sun") sunbathes(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.clock);
  else if (p.state === "sit" || p.state === "desk") seated(s, l, p);
  else if (p.state === "sleep") asleep(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p);
  else if (p.state === "bed")
    tuckedIn(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.clock, p.blanket ?? WARD);
  else if (p.state === "cloth" || p.state === "spot" || p.state === "open")
    onTable(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.state, p.clock);
  else figure(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p);
}
