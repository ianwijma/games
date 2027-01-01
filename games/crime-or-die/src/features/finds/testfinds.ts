/** For the tests of what lies on the street, `rules*.test.ts`: a town of paper with nothing in it but players and a pavement. */
import type { Drop } from "../../play/drop";
import type { Guest, Hero } from "../../play/guest";
import type { Town } from "../../play/town";
import { earn } from "../../play/town/guests";
import type { Find } from "../../shops/finds";
import { Finds } from "./rules";


export type Spot = { x: number; y: number };
/** No street anywhere: the pavement is where the dice said, and then nothing lies there. */
const NOWHERE = (x: number, y: number) => ({ x, y });

export function paper(pavement: (x: number, y: number) => Spot = NOWHERE, root = "a city") {
  /** What everybody was told, in that order. */
  const told: unknown[][] = [];
  const heat = new Map<Guest, number>();
  const guests: Guest[] = [];
  const town = {
    ...{ now: 100, guests, flow: { city: { root } }, ground: { pavement } },
    earn: (who: Guest, much: number, x: number, y: number, found?: boolean) =>
      earn(town, who, much, x, y, found),
    show: ({ size, x, y }: { size: number } & Spot) => told.push(["shown", size, x, y]),
    police: {
      fileOf: (who: Guest) => ({ heat: heat.get(who) ?? 0 }),
      handed: (who: Guest) => told.push(["handed", who.id]),
    },
  } as unknown as Town;
  const supplies = new Finds(town);
  /** They put down so much there, or lose it. */
  const leaves = (who: Guest, much: number, x = who.hero.x, y = who.hero.y) =>
    supplies.leaveBag(who, much, x, y);
  /** Somebody comes in there. `uses`: what they have a use for. */
  const comes = (id: string | undefined, x: number, y = 0, uses = (_: Find) => true) => {
    const hero = { x, y, h: 0, z: 0, down: 0, car: null, rides: null } as unknown as Hero;
    const guest = {
      ...{ hero, away: false, shop: 0, ...(id !== undefined && { id }) },
      takes({ what }: Drop) {
        if (!uses(what)) return false;
        told.push(["has", id, what]);
        return true;
      },
      earned: (much: number, found?: boolean) => told.push(["earned", id, much, found]),
    } as unknown as Guest;
    guests.push(guest);
    return guest;
  };
  const inner = supplies as unknown as {
    made: number;
    partOf(i: number, j: number): Omit<Drop, "id"> | null;
  };
  const ids = () => supplies.all.map((d) => d.id);
  /** What everybody was told since the last time. */
  const news = () => told.splice(0);
  const cash = (x: number, much: number, more: Partial<Drop> = {}, y = 0, h = 0) => {
    supplies.drop("cash", { x, y, h }, { much, ...more });
    return supplies.all.at(-1)?.id ?? 0;
  };
  return { town, supplies, comes, heat, inner, ids, news, cash, leaves };
}
