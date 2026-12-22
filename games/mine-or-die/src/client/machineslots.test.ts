/**
 * The machine panel's taps and drags as plain functions (spec 3A, "By hand" and "Screens"): the same
 * `slotTap` and `slotDrop` as the sheet, with a machine's slots as more places.
 */
import { describe, expect, it } from "vitest";
import type { Slot } from "../items";
import { SLOT_FUEL, SLOT_OUT } from "../machine";
import type { MachineState } from "../types";
import {
  INITIAL_UI,
  isMuted,
  MACHINE_BASE,
  type MachineView,
  machinePlace,
  machineSlotOf,
  slotDrop,
  slotTap,
  type UiState,
} from "./slots";

const open: UiState = { ...INITIAL_UI, open: true };
const picked = (n: number): UiState => ({ ...open, picked: n });
const view = (state: Partial<MachineState> = {}): MachineView => ({
  x: 70,
  y: 60,
  kind: "smelter",
  state: { r: "iron-plate", in: [0], out: 0, t: 0, ...state },
});
const bag: Slot[] = [
  { item: "iron-ore", n: 5 },
  { item: "wood", n: 2 },
  { item: "coal", n: 4 },
];

describe("places", () => {
  it("a machine slot is one number past the inventory", () => {
    expect(machinePlace(SLOT_OUT)).toBe(MACHINE_BASE + 4);
    expect(machineSlotOf(machinePlace(2))).toBe(2);
    expect(machineSlotOf(14)).toBeNull();
    expect(machineSlotOf(MACHINE_BASE + 5)).toBeNull();
  });
});

describe("slotTap with a machine", () => {
  it("an item picked, then an input that takes it: one machinePut, the pick is let go", () => {
    const r = slotTap(picked(0), machinePlace(0), bag, view());
    expect(r.send).toEqual({
      type: "machinePut",
      x: 70,
      y: 60,
      from: 0,
      item: "iron-ore",
      slot: 0,
    });
    expect(r.ui.picked).toBeNull();
  });

  it("the fuel slot takes coal with no recipe chosen", () => {
    const r = slotTap(picked(2), machinePlace(SLOT_FUEL), bag, view({ r: undefined, in: [] }));
    expect(r.send).toMatchObject({ type: "machinePut", item: "coal", slot: SLOT_FUEL });
  });

  it("a slot that refuses changes nothing and keeps the item picked", () => {
    for (const slot of [machinePlace(0), machinePlace(SLOT_FUEL), machinePlace(SLOT_OUT)]) {
      const r = slotTap(picked(1), slot, bag, view());
      expect(r.send).toBeUndefined();
      expect(r.ui.picked).toBe(1);
    }
  });

  it("a full slot refuses, a slot with room for part takes", () => {
    expect(slotTap(picked(0), machinePlace(0), bag, view({ in: [20] })).send).toBeUndefined();
    expect(slotTap(picked(0), machinePlace(0), bag, view({ in: [17] })).send).toBeDefined();
  });

  it("nothing picked: a slot with something in it is taken, an empty one is not", () => {
    expect(slotTap(open, machinePlace(SLOT_OUT), bag, view({ out: 3 })).send).toEqual({
      type: "machineTake",
      x: 70,
      y: 60,
      slot: SLOT_OUT,
    });
    expect(slotTap(open, machinePlace(0), bag, view({ in: [2] })).send).toMatchObject({ slot: 0 });
    expect(slotTap(open, machinePlace(SLOT_OUT), bag, view()).send).toBeUndefined();
    expect(slotTap(open, machinePlace(0), bag, view()).send).toBeUndefined();
  });

  it("with no machine open, or the sheet closed, a machine place does nothing", () => {
    expect(slotTap(picked(0), machinePlace(0), bag, null).send).toBeUndefined();
    expect(slotTap(INITIAL_UI, machinePlace(SLOT_OUT), bag, view({ out: 3 })).send).toBeUndefined();
  });

  it("inventory slots work as before with a machine open", () => {
    expect(slotTap(picked(0), 7, bag, view()).send).toEqual({ type: "move", from: 0, to: 7 });
    expect(slotTap(open, 0, bag, view()).ui.picked).toBe(0);
  });
});

describe("isMuted", () => {
  it("nothing is muted with nothing picked", () => {
    for (const s of [0, SLOT_FUEL, SLOT_OUT]) {
      expect(isMuted(open, machinePlace(s), bag, view())).toBe(false);
    }
  });

  it("with an item picked, the slots that do not take it are muted and the others are not", () => {
    const m = view();
    expect(isMuted(picked(0), machinePlace(0), bag, m)).toBe(false);
    expect(isMuted(picked(0), machinePlace(SLOT_FUEL), bag, m)).toBe(true);
    expect(isMuted(picked(0), machinePlace(SLOT_OUT), bag, m)).toBe(true);
    expect(isMuted(picked(2), machinePlace(SLOT_FUEL), bag, m)).toBe(false);
    expect(isMuted(picked(2), machinePlace(0), bag, m)).toBe(true);
    // A full slot is muted too; an inventory slot never is.
    expect(isMuted(picked(0), machinePlace(0), bag, view({ in: [20] }))).toBe(true);
    expect(isMuted(picked(0), 9, bag, m)).toBe(false);
  });
});

describe("slotDrop with a machine", () => {
  it("an item onto a machine slot is put, a machine slot onto the bag is taken", () => {
    expect(slotDrop(open, 0, machinePlace(0), bag, view()).send).toMatchObject({
      type: "machinePut",
      from: 0,
      slot: 0,
    });
    expect(slotDrop(open, machinePlace(SLOT_OUT), 8, bag, view({ out: 2 })).send).toEqual({
      type: "machineTake",
      x: 70,
      y: 60,
      slot: SLOT_OUT,
    });
  });

  it("a refusing slot, two machine slots, an empty slot and outside send nothing", () => {
    expect(slotDrop(open, 1, machinePlace(0), bag, view()).send).toBeUndefined();
    expect(
      slotDrop(open, machinePlace(0), machinePlace(SLOT_OUT), bag, view({ in: [1] })).send,
    ).toBeUndefined();
    expect(slotDrop(open, machinePlace(SLOT_OUT), 8, bag, view()).send).toBeUndefined();
    expect(
      slotDrop(open, machinePlace(SLOT_OUT), null, bag, view({ out: 2 })).send,
    ).toBeUndefined();
    expect(slotDrop(open, 0, machinePlace(0), bag, null).send).toBeUndefined();
  });

  it("a drop on its own place is nothing, and the pick is let go", () => {
    const r = slotDrop(picked(0), 0, 0, bag, view());
    expect(r.send).toBeUndefined();
    expect(r.ui.picked).toBeNull();
  });

  it("between inventory slots it is the move it was", () => {
    expect(slotDrop(open, 0, 6, bag).send).toEqual({ type: "move", from: 0, to: 6 });
  });
});
