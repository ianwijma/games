/**
 * Buyers and wanted cars: a friend sells a car to the crane in the harbour, that puts it on a ship. Meanwhile a guest finds the car
 * that somebody wants today, sells it at a chop shop, brings a wreck to the press, and sells a load and then the lorry it was on.
 */
import type { Dealer, Pad, Wanted } from "../door";
import { EMPTY, PLAIN, type Scene } from "../kit";
import { cannot, goes, must, takes } from "./moves";

/** What the scene asks for, and what somebody pays for it without a scratch. */
const [MODEL, PRICE] = ["skarn", 2000] as const;

export const BUYERS: Scene = {
  name: "road/buyers",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  play(on, door) {
    const { buyersIn, speedOf } = door;
    const { town, room } = on;
    const me = on.me(1);
    const buyers = buyersIn(town);
    const padOf = (what: Dealer): Pad => {
      const pad = buyers.all.find((p) => p.what === what);
      if (!pad) throw new Error(`Nobody for ${what}`);
      return pad;
    };
    const wayOf = (pad: Pad) => Math.atan2(pad.dy, pad.dx);
    const moneyOf = (n: number) => on.guest(n).money;

    // The crane takes the longest, so that is first.
    const crane = padOf("export");
    takes(on, 0, on.car("merrow", crane.x, crane.y, wayOf(crane)));
    const shipped = town.loose[0];
    let before = moneyOf(0);
    on.does(0, on.me(0).sale()?.label ?? "Ship it");
    on.run(0.1);
    on.sure("the friend is paid", moneyOf(0) > before);
    on.sure("the crane is at it", buyers.deals.length === 1);

    // The list of today, as the rules of the game make it (`features/dealers/round.ts`): the car is somewhere in a circle.
    let k = 0;
    const spot = room.live.hides(0, MODEL, 0, () => (++k * 0.618) % 1);
    const hidden = room.live.hidden(0);
    if (!spot || !hidden) throw new Error("Nowhere to hide it");
    const wanted: Wanted = {
      nr: 1,
      cars: [{ name: MODEL, price: PRICE, ...spot, sold: false }],
    };
    for (const t of [town, ...room.pages.map((p) => p.mirror)]) buyersIn(t).wanted = wanted;
    const found = takes(on, 1, hidden);
    on.sure("they know that somebody wants it", me.wish !== null);

    // Onto the mat of a chop shop, with a dent. That costs something.
    const chop = padOf("chop");
    hidden.damage = 10;
    goes(found, chop.x - chop.dx * 3, chop.y - chop.dy * 3, wayOf(chop), 4);
    on.until("the car is on the mat", 1, () => Math.hypot(found.x - chop.x, found.y - chop.y) < 1);
    on.wish(1, { hand: true });
    on.until("it stands still", 1, () => speedOf(found) < 0.5);
    on.wish(1);
    on.run(0.2);
    before = moneyOf(1);
    on.does(1, me.sale()?.label ?? "Sell it");
    on.run(0.3);
    // How much exactly is in the fingerprint. More than any other car of this kind brings, and less than without a dent.
    const got = moneyOf(1) - before;
    on.sure("they pay for a dented one", got > PRICE / 2 && got < PRICE);
    on.sure("nobody wants another one", buyers.wanted.cars[0]?.sold === true);

    // The press takes a wreck. The harbour had one of this model already, so it brings less than usual.
    // Another chop shop does not want it, and says why.
    const chops = buyers.all.filter((p) => p.what === "chop");
    const picky = must("second chop shop", chops[1]);
    const press = padOf("press");
    const wreck = on.car("merrow", picky.x, picky.y, wayOf(picky));
    wreck.damage = 70;
    const dented = takes(on, 1, wreck);
    const no = me.sale();
    on.sure("a chop shop does not pay for a wreck", no !== null && no.price === null);
    cannot(on, door, 1, no?.label ?? "");
    on.sure("and does not take it", !me.sell());
    goes(dented, press.x, press.y, wayOf(press));
    on.run(0.3);
    before = moneyOf(1);
    on.does(1, me.sale()?.label ?? "Crush it");
    on.run(0.3);
    on.sure("they pay for a wreck", moneyOf(1) > before);

    // First what is on the lorry, and then the lorry.
    const shed = padOf("loads");
    const lorry = on.car("cratewell", shed.x, shed.y, wayOf(shed));
    lorry.load = 3;
    takes(on, 1, lorry);
    before = moneyOf(1);
    on.does(1, me.sale()?.label ?? "Sell the load");
    on.run(0.3);
    const load = moneyOf(1) - before;
    on.sure("they pay for the load", load > 0 && (lorry.load ?? 0) === 0);
    on.sure("and the lorry is still theirs", on.guest(1).hero.car === lorry);
    on.does(1, me.sale()?.label ?? "Sell it");
    on.run(0.3);
    on.sure("they pay for the lorry too", moneyOf(1) > before + load);
    on.until("everything is gone", 12, () => buyers.deals.length === 0);
    on.sure("the first car is on the ship", !!shipped && !town.loose.includes(shipped));
    on.sure("a cube lies beside the press", buyers.cubes.length > 0);
  },
};
