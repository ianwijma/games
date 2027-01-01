/**
 * What a page does with something that happened, of all that has no file of its own yet. What stands in here and why: `../happening.ts`.
 */
import { blast, hasHeft } from "../../drive/heft";
import { lookFrom } from "../../people/dressed";
import { BOOM } from "../../play/bang";
import { PATROL } from "../../play/patrol";
import type { Happenings } from "../happening";
import type { ThisPage } from "./piece";

export const EVENTS = {
  took(page, e) {
    for (let i = 0; i + 2 < e.keys.length; i += 3) {
      const [name, x, y] = [e.keys[i] as string, Number(e.keys[i + 1]), Number(e.keys[i + 2])];
      page.stands.gone(name, x, y);
      page.names.set(name, { x, y, epoch: page.epoch });
    }
  },

  // --- What is done to one player, or what they did ---

  blow(page, e, myself) {
    if (e.to === myself) page.me?.fight.beaten(e.much, e.vx, e.vy, e.how);
  },
  burn(page, e, myself) {
    if (e.to === myself) page.me?.fight.scalded(e.much);
  },
  ram(page, e, myself) {
    if (e.to === myself) page.felt(e);
  },
  got(page, e, myself) {
    if (e.to === myself) page.me?.finds(e.what);
  },
  haul(page, e, myself) {
    if (e.to === myself) page.me?.hauled(e);
  },
  gain(page, e, myself) {
    if (e.to === myself) page.me?.gains(e, e.x, e.y);
  },
  bill(page, e, myself) {
    if (e.to === myself && page.me) page.me.bill = e.bill;
  },
  stats(page, e, myself) {
    if (e.to === myself) page.stats = e.stats;
  },

  // --- In and round a shop ---

  /** Somebody in a shop was hit. Who did it saw it already, but not when several blows count as one. */
  inside(page, e, myself) {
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
  },
  fled(page, e) {
    page.callers.fled(e.shop);
    page.me?.hearsOf(e.shop, e.x, e.y);
  },
  caller(page, e) {
    const look = lookFrom(e);
    const caller = look && { slot: e.slot, trip: e.trip, look };
    if (caller) page.callers.met(e.shop, caller);
    if (caller) page.me?.knows(e.shop)?.comings.welcomes(caller, e.door);
  },
  holdup(page, e, myself) {
    if (e.by !== myself) page.me?.seesHoldup(e.shop, e.stall);
  },

  // --- Shots and explosions ---

  shot(page, e) {
    page.me?.glimpse(e, e.arm, e.shop);
  },
  shell(page, e, myself) {
    if (e.by === myself || !page.me) return;
    const car = page.byId.get(e.car) ?? null;
    // Of nobody who plays: then it is of the army.
    const by = e.by === "" ? PATROL : null;
    page.shells.launch(by, e.arm, e, e.far, page.me.near, e.shop, car);
  },
  /** In a shop: `see` is for on the street. */
  boom(page, e, myself) {
    if (page.me?.shop !== e.shop) return;
    const { x, y, h, size = BOOM } = e;
    page.shells.over(x, y, 5);
    page.show({ kind: "blast", x, y, h, size });
    if (size < BOOM) page.show({ kind: "party", x, y, h, size });
    if (page.friendlyFire || e.by === myself) page.me.blasted(x, y, size, null, e.shop);
    if (e.by === myself) page.me.quake(x, y, size);
  },
  /** Something to look at. An explosion is one too, and does more than that. */
  see(page, e, myself) {
    if (e.by !== undefined && e.by === myself) return;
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
  },
} satisfies Partial<Happenings<ThisPage>>;
