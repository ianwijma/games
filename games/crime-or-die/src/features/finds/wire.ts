/** What lies about: things to pick up, and bags with cash. */
import type { BagMark } from "../../play/drop";
import type { WirePart } from "../../room/part";
import type { Near, NearReader, NearWriter } from "../../room/wire/near";
import { FINDS } from "../../shops/finds";

/** How many things that lie on the street somebody hears of. */
const MOST_DROPS = 12;

function packDrops(w: NearWriter, near: Pick<Near, "drops">) {
  w.list(near.drops, w.most * 0.65, (d) => {
    w.u16(d.id);
    w.u8(FINDS.indexOf(d.what));
    w.spot(d.x, d.y);
    // The deepest line of the metro lies more than thirty metres down.
    w.i16(d.h * 100);
  });
}
function packBags(w: NearWriter, near: Pick<Near, "bags">) {
  // To the metre as well. Even the most there can be take 400 bytes.
  w.list(near.bags, w.most * 0.8, (b) => {
    w.u16(b.id);
    w.i16(b.x - w.x);
    w.i16(b.y - w.y);
    w.u32(Math.min(0x7fffffff, Math.round(b.much)) * 2 + (b.mine ? 1 : 0));
  });
}
function readDrops(r: NearReader, near: Pick<Near, "drops">) {
  near.drops = r.list(() => {
    const [id, what] = [r.u16(), FINDS[r.u8()] ?? "crate"];
    const [dx, dy] = r.spot();
    return { id, what, x: dx, y: dy, h: r.i16() / 100 };
  });
}
function readBags(r: NearReader, near: Pick<Near, "bags">) {
  near.bags = r.list((): BagMark => {
    const [id, bx, by, much] = [r.u16(), r.x + r.i16(), r.y + r.i16(), r.u32()];
    return { id, x: bx, y: by, much: Math.floor(much / 2), mine: much % 2 === 1 };
  });
}
/** `ack`, out of `PLAYER`: a bag that they picked up stays away until the town knows that. */
export const DROPS: WirePart<"drops", "ack"> = {
  near({ town }, v, near, around) {
    // On the street they hear of the street, and in a shop of that shop.
    const here = town.systems.finds.all.filter((o) => o.shop === v.shop);
    near.drops = around.closest(here, 4, MOST_DROPS);
  },
  pack: packDrops,
  read: readDrops,
  hear({ systems }, { drops, ack }, hearing) {
    systems.finds.hears(drops, ack, hearing);
  },
};
export const BAGS: WirePart<"bags"> = {
  near({ town }, v, near) {
    near.bags = town.systems.finds.bagsFor(v);
  },
  pack: packBags,
  read: readBags,
  hear({ systems }, { bags }, hearing) {
    systems.finds.sacks = bags.map((b) => hearing.onDeck(b));
  },
};
