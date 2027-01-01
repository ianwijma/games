/** The cranes that somebody works by hand. */
import type { WirePart } from "../../room/part";
import type { Near, NearCrane, NearReader, NearWriter } from "../../room/wire/near";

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
/** `load`, out of `PLAYER`: what the town has on their own hook. When it is something else for too long, it is not there. */
export const CRANES: WirePart<"cranes", "load"> = {
  near({ guests }, v, near, around) {
    near.cranes = [...guests.values()].flatMap(({ rig }): NearCrane[] => {
      // Its arm can reach onto the screen from outside.
      if (!rig?.crane || !around.inside(rig, 60)) return [];
      const { crane: key, turn, out, high } = rig;
      return [{ key, mine: rig === v.rig, turn, out, high }];
    });
  },
  pack: packCranes,
  read: readCranes,
  hear({ systems }, { cranes, load }, { t }) {
    systems.docks.hears(cranes, load, t);
  },
};
