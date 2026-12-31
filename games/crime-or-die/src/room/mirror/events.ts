/**
 * What a page does with something that happened. The owner's device says that once, to everybody: see `TownEvent`. Whom it is for and in
 * which shop it was each page finds out by itself, and whoever did it saw it already.
 */
import { blast, hasHeft } from "../../drive/heft";
import { BOOM } from "../../play/bang";
import { PATROL } from "../../play/patrol";
import { lookFrom, type TownEvent } from "../wire";
import type { ThisPage } from "./piece";



  /** Something happened. `by` this player: then they saw it already. */
  export function happened(page: ThisPage, e: TownEvent, myself: string | null) {
    if (e.k === "took") {
      for (let i = 0; i + 2 < e.keys.length; i += 3) {
        const [name, x, y] = [e.keys[i] as string, Number(e.keys[i + 1]), Number(e.keys[i + 2])];
        page.stands.gone(name, x, y);
        page.names.set(name, { x, y, epoch: page.epoch });
      }
      return;
    }
    if (e.k === "blow" && e.to === myself) page.me?.fight.beaten(e.much, e.vx, e.vy, e.how);
    if (e.k === "bill" && e.to === myself && page.me) page.me.bill = e.bill;
    if (e.k === "stats" && e.to === myself) page.stats = e.stats;
    if (e.k === "burn" && e.to === myself) page.me?.fight.scalded(e.much);
    if (e.k === "shell" && e.by !== myself && page.me) {
      const car = page.byId.get(e.car) ?? null;
      // Of nobody who plays: then it is of the army.
      const by = e.by === "" ? PATROL : null;
      page.shells.launch(by, e.arm, e, e.far, page.me.near, e.shop, car);
    }
    if (e.k === "got" && e.to === myself) page.me?.finds(e.what);
    if (e.k === "haul" && e.to === myself) page.me?.hauled(e);
    if (e.k === "inside") within(page, e, myself);
    if (e.k === "fled") {
      page.callers.fled(e.shop);
      page.me?.hearsOf(e.shop, e.x, e.y);
    }
    if (e.k === "caller") {
      const look = lookFrom(e);
      const caller = look && { slot: e.slot, trip: e.trip, look };
      if (caller) page.callers.met(e.shop, caller);
      if (caller) page.me?.knows(e.shop)?.comings.welcomes(caller, e.door);
    }
    if (e.k === "holdup" && e.by !== myself) page.me?.seesHoldup(e.shop, e.stall);
    if (e.k === "gain" && e.to === myself) page.me?.gains(e, e.x, e.y);
    if (e.k === "ram" && e.to === myself) page.felt(e);
    if (e.k === "shot") page.me?.glimpse(e, e.arm, e.shop);
    if (e.k === "boom" && page.me?.shop === e.shop) {
      const { x, y, h, size = BOOM } = e;
      page.shells.over(x, y, 5);
      page.show({ kind: "blast", x, y, h, size });
      if (size < BOOM) page.show({ kind: "party", x, y, h, size });
      if (page.friendlyFire || e.by === myself) page.me.blasted(x, y, size, null, e.shop);
      if (e.by === myself) page.me.quake(x, y, size);
    }
    if (e.k !== "see" || (e.by !== undefined && e.by === myself)) return;
    // Through the walls of a shop nobody sees anything.
    if (e.shop !== undefined && e.shop !== page.me?.shop) return;
    const { me } = page;
    page.show(e.s);
    if (e.s.kind !== "blast" || !me) return;
    const { x, y, size } = e.s;
    const car = e.car === undefined ? undefined : page.byId.get(e.car);
    if (car) Object.assign(car, { damage: 100, fuse: -2 });
    if (car && me.hero.car === car) page.wheel = null;
    page.shells.over(x, y, 8);
    // The rocket of a friend, while friendly fire is off.
    if (e.of !== undefined && e.of !== myself && !page.friendlyFire) return;
    me.blasted(x, y, size, car ?? null);
    // Only this page moves the car they drive, so only here the blast can throw it.
    const own = me.hero.car;
    if (own && own !== car && hasHeft(own)) blast(own, x, y, size);
  }

  /** Somebody in a shop was hit. Who did it saw it already, but not when several blows count as one. */
  function within(page: ThisPage, e: Extract<TownEvent, { k: "inside" }>, myself: string | null) {
    if (e.by === myself && !e.down) return;
    // Also for a shop they only walk past, or are not even close to: when they come in, the same people lie there.
    const { me } = page;
    if (e.down && e.hurts) page.remembers(e.shop, e.n);
    for (const place of me ? [...me.shops.values(), ...me.halls] : []) {
      if (place.id !== e.shop) continue;
      if (place === me?.company || place === me?.hole) {
        // The people there know who it was, also when that is somebody on another page.
        const foe = e.by === myself ? me.foeIn(place) : me.rivalIn(place, e.by);
        page.brawled(place, e.n, e.down, e, foe);
      } else if (e.down) place.floor(e.n, e.vx, e.vy, e.hurts, false);
    }
  }
