/** The cranes that somebody works by hand. */
import type { Near, NearCrane, NearReader, NearWriter, Packs } from "./near";

function packCranes(w: NearWriter, near: Pick<Near, "cranes">) {
  w.list(near.cranes, w.most * 0.6, (c) => {
    // `spot:island:number`: see `Machine.key`.
    const [, island, spot_] = c.key.split(":").map(Number);
    w.u8((c.mine ? 128 : 0) | (island ?? 0));
    w.u32(spot_ ?? 0);
    w.turn16(c.turn);
    w.i16(c.out * 100);
    w.i16(c.high * 100);
  });
}
function readCranes(r: NearReader, near: Pick<Near, "cranes">) {
  near.cranes = r.list((): NearCrane => {
    const [bits, number] = [r.u8(), r.u32()];
    const [turn_, out, high] = [r.turn16(), r.i16() / 100, r.i16() / 100];
    const key = `spot:${bits & 127}:${number}`;
    return { key, mine: (bits & 128) > 0, turn: turn_, out, high };
  });
}
export const CRANES: Packs<"cranes"> = { pack: packCranes, read: readCranes };
