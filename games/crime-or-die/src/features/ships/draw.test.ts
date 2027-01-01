/**
 * Which picture of a container ship there is when: whole, with holes, on fire, broken, and far away. What those look like is pinned in
 * `draw/frames.test.ts`, with a real city round it. Here every state is one step from the next.
 */
import { expect, test } from "vitest";
import { swell } from "../../draw/afloat";
import { hullOf } from "../../draw/hulls";
import { drawLoose } from "../../draw/loose";
import { drawRound } from "../../draw/rounds";
import { bubbles } from "../../draw/sinks";
import { Solids } from "../../draw/solids";
import { parked } from "../../drive/car";
import { colourOf, vehicleOf } from "../../drive/vehicles";
import type { Loose } from "../../play/loose";
import { BREAKS, LEAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { leftOf, SHIP, stacksOf } from "../../play/vessel";
import { SHIPS } from "./draw";
import { drawShip, LAMPS, type ShipDress } from "./draw-hull";
import { drawDeckFires, drawHalves, drawHoles } from "./draw-wreck";

const [X, Y, DIR] = [40, -30, -2.2] as const;
const RED = [200, 60, 50] as const;
const CLOCK = 12.3;
const bytes = (s: Solids) => [s.out, s.tips].map((p) => Buffer.from(p.done()).toString("base64"));

/** A ship in this state, and all that is drawn of it. `burns`: for so many seconds. Below zero: it does not. */
function scene(more: Partial<Loose> = {}, { dark = 0, burns = -1, gone = 0 } = {}) {
  const spills = { burnsFor: () => burns, fireOf: (_: Loose, k: number) => (k < 3 ? 1 : 0) };
  const town = { systems: { ships: { spills } } };
  const own = { ...parked(vehicleOf(SHIP.name), X, Y, DIR), dice: 0.4, h: -1.1, fuse: Infinity };
  const car = { ...own, ...more } as unknown as Loose;
  const layers = () => {
    const [layer, solids, glows] = [new Solids(), new Solids(), [] as unknown[]];
    const life = { dark, solids, glow: (...given: unknown[]) => glows.push(given) };
    const at = { life, layer, car, town, colour: RED, gone, clock: CLOCK };
    return {
      layer,
      solids,
      glows,
      life,
      at,
      o: () => layer.at(X, Y, Math.cos(DIR), Math.sin(DIR)),
    };
  };
  const all = ({ layer, solids, glows }: ReturnType<typeof layers>) => [
    ...[...bytes(layer), ...bytes(solids), glows],
  ];
  /** What `SHIPS` makes of it, and whether nothing of a whole one is left. */
  const drawn = () => {
    const own = layers();
    const lost = SHIPS.lost(own.at as never);
    const o = own.o();
    if (!lost) SHIPS.afloat(o, own.at as never);
    return { lost, all: all(own), soot: o.soot, covered: o.covered };
  };
  /** The same by hand. */
  const as = (draw: (own: ReturnType<typeof layers>) => void) => {
    const own = layers();
    draw(own);
    return all(own);
  };
  const dress = (more: Partial<ShipDress> = {}): ShipDress => ({
    ...{ colour: RED, dice: 0.4, left: leftOf(stacksOf(0.4), gone), open: false },
    ...more,
  });
  return { car, spills, drawn, as, dress };
}

test("a container ship draws itself, and no other boat does", () => {
  expect(hullOf(SHIP.name)).toBe(SHIPS);
  for (const name of ["godmother", "tax-haven", "splashback", "ferrywell", ""]) {
    expect(hullOf(name), name).toBeUndefined();
  }
});

test("far away it has its own colour, all of its containers, and no small things", () => {
  const [own, other] = [new Solids(), new Solids()];
  SHIPS.plain(own.at(X, Y, 1, 0), 0.7);
  const colour = colourOf(vehicleOf(SHIP.name), 0.7);
  drawShip(other.at(X, Y, 1, 0), { colour, dice: 0.7, plain: true });
  expect(bytes(own)).toEqual(bytes(other));
  // And that is what comes in the picture of one on its round.
  const sails = { id: "s", x: X, y: Y, dx: 1, dy: 0, v: 4.6, dice: 0.7, tractor: null } as const;
  const round = new Solids();
  drawRound({ solids: round, dark: 0 } as never, { ...sails, boat: "boxship" }, CLOCK, true, null);
  expect(bytes(round)).toEqual(bytes(other));
});

test("between its first blast and its last one it is a whole ship on fire, and not a boat that sinks", () => {
  const sunk = 2 / sinksFor({ long: SHIP.long });
  const { car, spills, dress } = scene({ damage: 100, fuse: -2, sunk, colour: RED }, { burns: 27 });
  const seen = (draw: (life: { solids: Solids }) => void) => {
    const [solids, glows] = [new Solids(), [] as unknown[]];
    draw({ ...{ solids, dark: 0 }, ...{ glow: (...given: unknown[]) => void glows.push(given) } });
    return [...bytes(solids), glows];
  };
  const town = {
    ...{ hasSiren: () => false, driverOf: () => null, hasPassenger: () => false },
    systems: { ships: { spills, rampsOf: () => [0, 0] } },
  };
  const world = { flow: {}, town, loose: [car], job: null, dealers: { deals: [] } };
  const burns = seen((life) => {
    const o = life.solids.at(X, Y, Math.cos(DIR), Math.sin(DIR), swell(car, CLOCK));
    o.soot = 0.25 + (0.25 * 2) / BREAKS;
    drawShip(o, dress({ open: true }));
    o.soot = 0;
    drawDeckFires(life as never, spills as never, car, CLOCK);
  });
  expect(seen((life) => drawLoose(life as never, [], world as never, CLOCK))).toEqual(burns);
});

test("a whole one, without what a job took off it", () => {
  for (const gone of [0, 3]) {
    const { drawn, as, dress } = scene({}, { gone });
    expect(drawn()).toMatchObject({ lost: false, soot: 0, covered: null });
    expect(drawn().all).toEqual(as(({ o }) => drawShip(o(), dress())));
  }
  expect(scene({}, { gone: 3 }).drawn().all).not.toEqual(scene().drawn().all);
});

test("with as many holes as it takes to leak it smokes", () => {
  const whole = scene({ damage: LEAKS - 0.1 });
  expect(whole.drawn().all).toEqual(whole.as(({ o }) => drawShip(o(), whole.dress())));
  const holed = scene({ damage: LEAKS });
  const smokes = holed.as(({ o, life }) => {
    drawShip(o(), holed.dress());
    drawHoles(life as never, holed.car, CLOCK);
  });
  expect(holed.drawn().all).toEqual(smokes);
});

test("on fire it has no railing and no lamps, and it burns from the very first moment", () => {
  for (const burns of [0, 9]) {
    const { car, spills, drawn, as, dress } = scene({ damage: 90 }, { burns, dark: 1 });
    const fire = as(({ o, life }) => {
      drawShip(o(), dress({ open: true }));
      drawDeckFires(life as never, spills as never, car, CLOCK);
    });
    expect(drawn().all).toEqual(fire);
  }
});

test("after its first blast it gets blacker", () => {
  const more = { damage: 100, fuse: -2, sunk: 2 / sinksFor({ long: SHIP.long }) };
  const { car, spills, drawn, as, dress } = scene(more, { burns: 27 });
  const black = as(({ o, life }) => {
    const own = o();
    own.soot = 0.25 + (0.25 * 2) / BREAKS;
    drawShip(own, dress({ open: true }));
    own.soot = 0;
    drawDeckFires(life as never, spills as never, car, CLOCK);
  });
  expect(drawn().all).toEqual(black);
  expect(drawn().soot).toBe(0);
});

test("once it broke there are two halves, with white water round them, and nothing else", () => {
  const at = (seconds: number) =>
    scene({ damage: 100, fuse: -2, sunk: seconds / sinksFor({ long: SHIP.long }) }, { gone: 2 });
  expect(at(BREAKS - 0.01).drawn().lost).toBe(false);
  const { car, drawn, as } = at(BREAKS + 6);
  const halves = as(({ layer, life }) =>
    drawHalves(life as never, layer, car, { colour: RED, gone: 2, clock: CLOCK }, (half) =>
      bubbles(layer, half, CLOCK),
    ),
  );
  expect(drawn()).toMatchObject({ lost: true, all: halves });
});

test("its lamps are on in the dark, each at its own place on the deck", () => {
  const glows = (more: Partial<Loose>, dark: number) => scene(more, { dark }).drawn().all.at(-1);
  expect([glows({}, 0.19), glows({ dim: true }, 1)]).toEqual([[], []]);
  const [c, s] = [Math.cos(DIR), Math.sin(DIR)];
  for (const dark of [0.2, 1]) {
    expect(glows({}, dark)).toEqual(
      LAMPS.map(([a, b, size]) => [
        ...[expect.closeTo(X + c * a - s * b, 6), expect.closeTo(Y + s * a + c * b, 6), size],
        ...[[255, 226, 176, 150 * dark], SHIP.deck],
      ]),
    );
  }
});
