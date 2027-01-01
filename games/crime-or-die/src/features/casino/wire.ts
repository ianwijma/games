/** What somebody in a casino sees: their table, who watches them, and the doors that stay closed to them. */
import type { TableView } from "../../casino/table";
import type { WirePart } from "../../room/part";
import type { Near, NearReader, NearWriter } from "../../room/wire/near";
import type { Watched } from "./types";

function packTable(w: NearWriter, near: Pick<Near, "table">) {
  // Every game has another shape, and only who plays has one: so as text.
  w.string(near.table ? JSON.stringify(near.table) : "");
}
function packBarred(w: NearWriter, near: Pick<Near, "barred">) {
  w.u8(near.barred.length);
  for (const shop of near.barred.slice(0, 255)) w.u32(shop);
}
function packWatched(w: NearWriter, near: Pick<Near, "watched">) {
  const { nerves = 0, blind = false, card = null, told = false } = near.watched ?? {};
  // Two bits, three times one, and the card: 0 is behind no table, and 1 a table without a hidden one.
  w.u8((near.watched ? 1 : 0) | (blind ? 2 : 0) | (told ? 4 : 0) | (nerves << 3));
  if (near.watched) w.u8(card === null ? 0 : card + 2);
}
function readTable(r: NearReader, near: Pick<Near, "table">) {
  const played = r.string();
  near.table = played ? (JSON.parse(played) as TableView) : null;
}
function readBarred(r: NearReader, near: Pick<Near, "barred">) {
  near.barred = Array.from({ length: r.u8() }, () => r.u32());
}
function readWatched(r: NearReader, near: Pick<Near, "watched">) {
  const eyes = r.u8();
  near.watched = null;
  if (eyes & 1) {
    const card = r.u8();
    const nerves = Math.min(2, (eyes >> 3) & 3) as Watched["nerves"];
    const what = { nerves, blind: (eyes & 2) > 0, told: (eyes & 4) > 0 };
    near.watched = { ...what, card: card === 0 ? null : card - 2 };
  }
}
/** `ack`, out of `PLAYER`: what the town said before it knew that they sat down is about another table. */
export const TABLE: WirePart<"table", "ack"> = {
  near({ town }, v, near) {
    near.table = town.systems.casinos.view(v);
  },
  pack: packTable,
  read: readTable,
  hear({ systems }, { table, ack }) {
    systems.casinos.hears(table, ack);
  },
};
export const BARRED: WirePart<"barred"> = {
  near({ town }, v, near) {
    near.barred = town.systems.casinos.barred(v);
  },
  pack: packBarred,
  read: readBarred,
  hear({ systems }, { barred }) {
    systems.casinos.shutFor = barred;
  },
};
export const WATCHED: WirePart<"watched"> = {
  near({ town }, v, near) {
    near.watched = town.systems.casinos.watched(v);
  },
  pack: packWatched,
  read: readWatched,
  hear({ systems }, { watched }) {
    systems.casinos.sees = watched;
  },
};
