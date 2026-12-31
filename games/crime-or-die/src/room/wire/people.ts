/** Everybody on the street who does not play. */
import type { Around } from "../around";
import type { Host, WirePart } from "../part";
import type { Visitor } from "../visitor";
import { folkLook, readFolkLook } from "./looks";
import type { Near, NearReader, NearWalker, NearWriter } from "./near";

/** Metres outside of a picture where they are told about, and the most that one player hears of. */
const [MORE, MOST] = [9, 130];

/** A medic who kneels is one that works, but looks different. */
const STATES = [
  ...(["walk", "stand", "wait", "cross", "dodge", "flee", "fly", "lie", "back", "work"] as const),
  ...(["kneel", "fight", "call"] as const),
] as const;
function packWalkers(w: NearWriter, near: Pick<Near, "walkers">) {
  w.packed.walkers = w.list(near.walkers, w.most, (p) => {
    w.u16(p.id);
    const high = p.z > 0.02 || Math.abs(p.low) > 0.05;
    w.u8(
      STATES.indexOf(p.state) |
        (p.look ? 16 : 0) |
        (p.hurt ? 32 : 0) |
        (p.burns ? 64 : 0) |
        (high ? 128 : 0),
    );
    w.spot(p.x, p.y);
    w.turn8(p.dir);
    w.u8(p.v * 10);
    if (high) {
      w.u8(p.z * 20);
      w.i8(p.low * 10);
    }
    if (p.look) folkLook(w, p.look.look, p.look.hangs);
  });
}
function readWalkers(r: NearReader, near: Pick<Near, "walkers">) {
  near.walkers = r.list((): NearWalker => {
    const [id, bits] = [r.u16(), r.u8()];
    const has = (bit: number) => (bits & bit) > 0;
    const [wx, wy] = r.spot();
    const [dir, v] = [r.turn8(), r.u8() / 10];
    const [z, low] = has(128) ? [r.u8() / 20, r.i8() / 10] : [0, 0];
    const look = has(16) ? readFolkLook(r) : null;
    const state = STATES[bits & 15] ?? "walk";
    return { id, x: wx, y: wy, z, low, dir, v, state, look, hurt: has(32), burns: has(64) };
  });
}
function tellWalkers(host: Host, v: Visitor, near: Pick<Near, "walkers">, around: Around) {
  const { town, flow } = host;
  const folk = flow.people.walkers.filter((p) => town.isSeen(v, p));
  near.walkers = around.closest(folk, MORE, MOST).map((p, i): NearWalker => {
    const id = host.handleOf(p);
    const state = p.state === "work" && flow.rescue.kneels(p) ? "kneel" : p.state;
    const look = around.looks("walkers", i, id) ? { look: p.look, hangs: p.hangs } : null;
    const { x, y, z, low } = p;
    // For who fights it is another one with every blow, so every page sees them swing.
    const hurt = p.state === "fight" ? p.swings % 2 === 1 : p.hurt;
    const [dir, burns] = [Math.atan2(p.dy, p.dx), town.mess.burns(p)];
    return { id, x, y, z, low, dir, v: p.v, state, hurt, burns, look };
  });
}
export const WALKERS: WirePart<"walkers"> = {
  near: tellWalkers,
  pack: packWalkers,
  read: readWalkers,
  hear({ street }, { walkers }, { t }) {
    street.hears(walkers, t);
  },
};
