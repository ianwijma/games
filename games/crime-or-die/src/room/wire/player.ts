/** The first stretch of the message: the player who hears it. */
import { packOwn, unpackOwn } from "../../play/upgrades";
import type { Host, WirePart } from "../part";
import type { Visitor } from "../visitor";
import type { Near, NearReader, NearWriter } from "./near";

/** How they are and where, by what the town knows. It comes first: all the rest is measured from there. */
type Player =
  | ("ack" | "money" | "health" | "armour" | "helped" | "asks" | "gear" | "ups")
  | ("car" | "along" | "load" | "x" | "y");
function tellPlayer(_host: Host, v: Visitor, near: Pick<Near, Player>) {
  const { hero, load } = v;
  near.ack = v.done;
  near.money = v.money;
  near.health = v.health;
  near.armour = v.armour;
  near.helped = v.helped;
  near.asks = v.asks;
  near.gear = v.gear;
  near.ups = v.ups;
  near.car = hero.car?.id ?? 0;
  near.along = hero.rides?.id ?? 0;
  near.load = load?.id ?? 0;
  near.x = hero.x;
  near.y = hero.y;
}
function packPlayer(w: NearWriter, near: Pick<Near, Player>) {
  w.u32(near.ack);
  w.i32(near.money);
  w.u8(Math.ceil(near.health));
  w.u8(Math.ceil(near.armour));
  w.u8(near.helped);
  w.u8(near.asks ? 1 : 0);
  w.u8(near.gear.length);
  for (const n of near.gear) w.i16(n);
  w.u8(packOwn(near.ups));
  w.u16(near.car);
  w.u16(near.along);
  w.u16(near.load);
  w.i32(near.x * 100);
  w.i32(near.y * 100);
  [w.x, w.y] = [Math.round(near.x * 100) / 100, Math.round(near.y * 100) / 100];
}
function readPlayer(r: NearReader, near: Pick<Near, Player>) {
  [near.ack, near.money] = [r.u32(), r.i32()];
  [near.health, near.armour, near.helped] = [r.u8(), r.u8(), r.u8()];
  near.asks = r.u8() === 1;
  near.gear = Array.from({ length: r.u8() }, () => r.i16());
  near.ups = unpackOwn(r.u8());
  [near.car, near.along, near.load] = [r.u16(), r.u16(), r.u16()];
  near.x = r.x = r.i32() / 100;
  near.y = r.y = r.i32() / 100;
}
/**
 * What a page does with it stays with the page: it is about its own row of reports, and about who sits where. It takes in here how often
 * they were brought to a station, too: that comes right before how often they were helped up.
 */
export const PLAYER: WirePart<Player, "jails"> = {
  near: tellPlayer,
  pack: packPlayer,
  read: readPlayer,
  hear(page, near) {
    page.hearsPlayer(near);
  },
};
