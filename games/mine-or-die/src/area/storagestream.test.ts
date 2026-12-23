/** An opened chest or mine goes to its opener only, live, and closes like a machine's (d324, d330). */
import { describe, expect, it } from "vitest";
import { pitCentre } from "../gen";
import type { Rig } from "../testing";
import { buildingAt, deltaOf, locate } from "../world";
import { openedMachine, wantMachine } from "./guest";
import { link, rigOf } from "./link";
import type { Json } from "./wire";

const SIDE = 512;
const C = pitCentre(SIDE);
const X = C + 5;
const Y = C + 6;

const mcOf = (pieces: readonly Json[]) =>
  pieces.filter((p) => (p as { k: string }).k === "mc") as unknown as { s: unknown }[];

const open = (rig: Rig, seat: number): void => {
  rig.act(seat, { type: "openMachine", x: X, y: Y, id: buildingAt(rig.world, X, Y)?.id ?? 0 });
};

function opening(kind: "chest" | "mine") {
  const rig = rigOf(3, SIDE);
  const b = rig.put(kind, X, Y, 0);
  for (let seat = 0; seat < 3; seat++) rig.place(seat, X - 1.5, Y + 0.5);
  const links = [link(rig, 0), link(rig, 1), link(rig, 2)] as const;
  for (const l of links) wantMachine(l.cache, { id: b.id, x: X, y: Y });
  return { rig, b, links };
}

describe("an opened chest", () => {
  it("streams its stacks to its openers only, and each sees the other's move", () => {
    const { rig, links } = opening("chest");
    const [a, b, other] = links;
    (rig.chestAt(X, Y) as unknown[])[0] = { item: "coal", n: 5 };
    open(rig, 0);
    open(rig, 1);
    expect(mcOf(a.step())).toMatchObject([{ s: { c: [{ item: "coal", n: 5 }, null, null] } }]);
    b.step();
    expect(mcOf(other.step())).toEqual([]);
    rig.act(1, { type: "machineTake", x: X, y: Y, slot: 0 });
    rig.run(8);
    a.step();
    b.step();
    for (const l of [a, b]) expect(openedMachine(l.cache)?.s).toEqual({ c: [null, null, null] });
    expect(openedMachine(other.cache)).toBeNull();
  });

  it("follows an arm that takes from it", () => {
    const { rig, links } = opening("chest");
    (rig.chestAt(X, Y) as unknown[])[0] = { item: "coal", n: 5 };
    open(rig, 0);
    links[0].step();
    rig.put("arm", X + 1, Y, 0);
    rig.run(60);
    links[0].step();
    expect(openedMachine(links[0].cache)?.s).toEqual({
      c: [{ item: "coal", n: 4 }, null, null],
    });
  });

  it("closes out of reach and when the chest is gone", () => {
    const { rig, links } = opening("chest");
    const [a, b] = links;
    open(rig, 0);
    open(rig, 1);
    a.step();
    b.step();
    rig.place(0, X + 30, Y);
    expect(mcOf(a.step())).toMatchObject([{ s: null }]);
    const { key, index } = locate(X, Y);
    const delta = deltaOf(rig.world, key);
    delete delta.b?.[index];
    delete delta.chest?.[index];
    expect(mcOf(b.step())).toMatchObject([{ s: null }]);
  });
});

describe("an opened mine", () => {
  it("shows its ore and what it holds, and the take", () => {
    const { rig, links } = opening("mine");
    const mine = rig.mineAt(X, Y) as NonNullable<ReturnType<Rig["mineAt"]>>;
    mine.ore = "copper-ore";
    mine.held = "copper-ore";
    open(rig, 0);
    links[0].step();
    expect(openedMachine(links[0].cache)?.s).toEqual({
      c: [{ item: "copper-ore", n: 1 }],
      ore: "copper-ore",
    });
    rig.act(0, { type: "machineTake", x: X, y: Y, slot: 0 });
    rig.world.area.ticks += 8;
    links[0].step();
    expect(openedMachine(links[0].cache)?.s).toEqual({ c: [null], ore: "copper-ore" });
  });
});
