/**
 * What breaks and what that pays: something small on the street, a piece of a building, a window that a bottle goes through, and all that
 * one explosion takes along as one amount. Also who is in the same place as somebody else, because a shop can be open to the street. No
 * screen.
 */
import { hashText } from "../../map/num";
import { shopId } from "../../shops/company";
import { paysFor } from "../../shops/pieces";
import { onMapOf } from "../../shops/units";
import type { Walker } from "../../traffic/people";
import type { Hit } from "../combo";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Town } from "../town";

/** Dollars for what somebody breaks on the street (feedback 209). What a building pays is in `shops/pieces.ts`. */
export const SMASHED = { small: 4, pole: 10, fence: 3, cart: 40, pier: 8 } as const;
/** And for somebody who is knocked over (row 14). */
export const PERSON = 25;
/** Seconds after an explosion in which the next one belongs to it, and the most that all of them together take. */
export const [CHAIN, LONGEST] = [1.6, 10];
/** Which sort of piece of a building this is, by its name. */
const sortOf = (key: string): string => key.slice(0, key.indexOf(":"));
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  /** Something small breaks and flies on with what hit it. A street lamp falls over. */
  export function smash(town: Town, k: Kerb, vx: number, vy: number, by: Guest | null = null) {
    const { x, y, h } = k;
    const what = k.pole ? "pole" : "small";
    if (!town.stands.taken.has(k.key)) town.rubble(by, what, SMASHED[what], x, y);
    town.stands.take(k.key, x, y);
    if (k.pole) town.show({ kind: "topple", x, y, h, vx, vy });
    else town.show({ kind: "shatter", x, y, h, vx, vy, made: k.made ?? "metal" });
  }
  /** Whether somebody inside a building is on the same floor. The street and a ground floor are one picture. */
  export function isSeen(town: Town, who: Pick<Guest, "shop" | "hero">, { indoors }: Walker): boolean {
    if (!indoors) return true;
    return indoors.level === 0 ? !town.hoses.isUp(who) : indoors.id === who.shop;
  }
  /** Whether these two are in the same place there: a shop that somebody drove into belongs to the street. */
  export function together(town: Town, a: number, b: number, x: number, y: number): boolean {
    if (a === b) return true;
    return a * b === 0 && town.stands.isOpenAt(a || b, x, y, 3);
  }
  /** Whether who walks on the street can see somebody and get at them: also in a shop that is open to it. */
  export function isOut(town: Town, { away, shop, hero }: Guest): boolean {
    return !away || (shop !== 0 && town.stands.isOpenAt(shop, hero.x, hero.y, 3));
  }
  /** A bottle breaks against the front of a shop. When that is a window it goes in, and burns on the other side. */
  export function throughWindow(town: Town, x: number, y: number, h: number, by: Guest | null) {
    if (Math.abs(h) > 1) return;
    const { stands } = town;
    for (const u of town.nearTo(x, y)?.doors ?? []) {
      const [dx, dy] = [x - u.x, y - u.y];
      const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
      if (a < -1 || a > u.wide + 1 || b < -1 || b > u.deep + 1 || stands.isOpen(u)) continue;
      const pane = stands.roomIn(u).pieces.find((p) => {
        const [ea, eb] = [a - clamp(a, p.a0, p.a1), b - clamp(b, p.b0, p.b1)];
        return p.pane !== undefined && p.outer && Math.hypot(ea, eb) < 0.6;
      });
      if (!pane) continue;
      const mid = { a: (pane.a0 + pane.a1) / 2, b: (pane.b0 + pane.b1) / 2 };
      const [px, py] = onMapOf(u, mid.a, mid.b);
      if (!stands.taken.has(pane.key)) town.tearDown(pane.key, px, py, 0, 0, "glass", by);
      // A step further in, wherever that is from this side.
      const [ia, ib] = [clamp(a, 1.2, u.wide - 1.2), clamp(b, 1.2, u.deep - 1.2)];
      const [ix, iy] = onMapOf(u, ia, ib);
      town.spread.catches(ix, iy, h, shopId(hashText(u.key)), 6, by);
      return;
    }
  }
  /** One panel of a fence goes, or a pane of a shop window: then it is made of "glass". */
  export function tearDown(town: Town, 
    key: string,
    x: number,
    y: number,
    vx: number,
    vy: number,
    made: string,
    by: Guest | null = null,
  ) {
    if (!town.stands.taken.has(key)) {
      const own = paysFor(key);
      town.rubble(by, own > 0 ? sortOf(key) : "fence", own || SMASHED.fence, x, y);
      // A slot machine has coins in it, and an alarm on it.
      const coins = by ? town.casinos.broken(key, by) : 0;
      if (by && coins > 0) {
        town.earn(by, coins, x, y, true);
        if (town.policed()) town.police.raided(by, 1);
      }
    }
    town.stands.take(key, x, y);
    town.show({ kind: "shatter", x, y, h: 0, vx, vy, made });
  }
  /** Breaking things is what pays here (feedback 209). `what`: which sort of thing it was. */
  export function rubble(town: Town, by: Guest | null, what: string, much: number, x: number, y: number, dead?: string) {
    if (!by || much <= 0) return;
    const none = { since: town.now, hits: new Map<string, number>(), dead: [] as string[] };
    const own = { ...(town.broke.get(by) ?? none), x, y };
    own.hits.set(what, (own.hits.get(what) ?? 0) + much);
    if (dead) own.dead.push(dead);
    town.broke.set(by, own);
  }
  /** An explosion of theirs knocks somebody out (feedback 274). `dead`: what kind of person, when they do not get up again. */
  export function fells(town: Town, by: Guest | null, x: number, y: number, dead?: string) {
    town.rubble(by, "person", PERSON, x, y, dead);
  }
  /**
   * One car after the other that explodes is still one amount, at the end of it. Otherwise it would be the same thing over and
   * over, and pay less every time (feedback 274).
   */
  export function paysOut(town: Town) {
    for (const [who, { hits, dead, x, y, since }] of town.broke) {
      const goesOn = (town.chains.get(who) ?? 0) > town.now && town.now - since < LONGEST;
      if (goesOn || town.now - since < 0.6) continue;
      town.broke.delete(who);
      const all = [...hits].map(([what, much]): Hit => ({ what, much }));
      for (const one of dead) all.push({ what: "person", much: 0, who: one });
      if (town.guests.includes(who)) town.harms(who, all, x, y);
    }
  }
  /** Everybody of the police in this shop falls who is so close to a spot. */
  export function throwsDown(town: Town, x: number, y: number, shop: number, reach: number, by: Guest | null) {
    for (const w of [...town.flow.people.walkers]) {
      const [dx, dy] = [w.x - x, w.y - y];
      const far = Math.hypot(dx, dy) || 1;
      if (w.indoors?.id !== shop || far > reach) continue;
      town.runDown(w, (dx / far) * 5, (dy / far) * 5, by, true);
    }
  }
