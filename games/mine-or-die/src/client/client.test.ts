/// <reference types="node" />
/**
 * The client's pure parts: the view's geometry, keys, the slot taps, the touch order, tap picking
 * and the screen's corners. The Board itself (React, jsdom) is in `../board.test.tsx`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addItem, emptyInventory } from "../inventory";
import { createRig } from "../testing";
import { TUNING } from "../tuning";
import {
  clampZoom,
  diamondAt,
  follow,
  GLIDE_STOP_MS,
  glide,
  screenToMove,
  toScreen,
  toTile,
  type View,
  ZOOM_MAX,
  ZOOM_MIN,
} from "./geometry";
import {
  createGestures,
  type GestureHost,
  knobOffset,
  STICK_RADIUS,
  STICK_ZONE,
  type StickState,
  TAP_MS,
  TAP_SLOP,
} from "./gestures";
import { keyMove } from "./keys";
import {
  CHAT_GAP,
  CHAT_LIFT,
  cornerRects,
  HOTBAR_H,
  INV_BTN_H,
  INV_BTN_W,
  overlaps,
} from "./layout";
import { actionFor, type Pickable, pickAt } from "./pick";
import { INITIAL_UI, makeable, reconcile, setOpen, setTab, slotTap, type UiState } from "./slots";

const view: View = { x: 10, y: 10, zoom: 1, w: 390, h: 780 };

describe("geometry", () => {
  it("turns a tile into a screen point and back", () => {
    for (const [x, y] of [
      [10, 10],
      [12.5, 7.25],
      [3, 30],
    ] as const) {
      const s = toScreen(view, x, y);
      const t = toTile(view, s.x, s.y);
      expect(t.x).toBeCloseTo(x, 9);
      expect(t.y).toBeCloseTo(y, 9);
    }
  });

  it("puts the camera's tile at the middle and +x down to the right, +y down to the left", () => {
    expect(toScreen(view, 10, 10)).toEqual({ x: 195, y: 390 });
    const right = toScreen(view, 11, 10);
    expect(right.x).toBeGreaterThan(195);
    expect(right.y).toBeGreaterThan(390);
    const left = toScreen(view, 10, 11);
    expect(left.x).toBeLessThan(195);
    expect(left.y).toBeGreaterThan(390);
  });

  it("zooms around the middle and clamps the zoom to 0.7..2", () => {
    const near = { ...view, zoom: 2 };
    expect(toScreen(near, 11, 10).x - 195).toBeCloseTo(2 * (toScreen(view, 11, 10).x - 195), 9);
    expect(clampZoom(0.1)).toBe(ZOOM_MIN);
    expect(clampZoom(9)).toBe(ZOOM_MAX);
    expect(clampZoom(1.3)).toBe(1.3);
  });

  it("finds the diamond under a finger", () => {
    const c = toScreen(view, 13.5, 8.5);
    expect(diamondAt(view, c.x, c.y)).toEqual({ x: 13, y: 8 });
  });

  it("maps a stick direction on the screen to a move along the tile axes, in 1/8 steps", () => {
    expect(screenToMove(0, 0)).toEqual({ x: 0, y: 0 });
    const up = screenToMove(0, -1);
    expect(up.x).toBeLessThan(0);
    expect(up.y).toBeLessThan(0);
    const right = screenToMove(1, 0);
    expect(right.x).toBeGreaterThan(0);
    expect(right.y).toBeLessThan(0);
    for (const v of [up, right, screenToMove(0.37, 0.81)]) {
      expect(v.x * 8).toBeCloseTo(Math.round(v.x * 8), 9);
      expect(v.y * 8).toBeCloseTo(Math.round(v.y * 8), 9);
    }
    // A half pull is a half-speed walk.
    expect(Math.hypot(screenToMove(0, -0.5).x, screenToMove(0, -0.5).y)).toBeLessThan(0.7);
  });

  it("eases the camera, and jumps with reduced motion or a long gap", () => {
    const cam = { x: 0, y: 0, zoom: 1 };
    follow(cam, { x: 2, y: 0 }, 16, { reducedMotion: false });
    expect(cam.x).toBeGreaterThan(0);
    expect(cam.x).toBeLessThan(2);
    follow(cam, { x: 2, y: 0 }, 16, { reducedMotion: true });
    expect(cam.x).toBe(2);
    follow(cam, { x: 50, y: 50 }, 16, { reducedMotion: false });
    expect(cam).toMatchObject({ x: 50, y: 50 });
  });

  it("glides the drawn walk evenly between the 30 Hz prediction steps, at any frame rate", () => {
    const step = 8.9 / 30; // tiles per prediction tick
    const run = (frameMs: number) => {
      const pos = { x: 0, y: 0 };
      let pred = 0;
      let tickAt = 0;
      const steps: number[] = [];
      let last = 0;
      for (let t = frameMs; t < 3000; t += frameMs) {
        while (tickAt <= t) {
          pred += step;
          tickAt += 1000 / 30;
        }
        glide(pos, { x: pred, y: 0 }, frameMs);
        steps.push(pos.x - last);
        last = pos.x;
      }
      return steps.slice(Math.floor(steps.length / 3));
    };
    for (const frameMs of [16.67, 8.33]) {
      const steps = run(frameMs);
      const raw = (step * frameMs) / (1000 / 30);
      // Monotonic, and every step within 35% of the even pace (the raw staircase goes 0 .. 2x).
      for (const s of steps) {
        expect(s).toBeGreaterThan(0);
        expect(Math.abs(s - raw)).toBeLessThan(raw * 0.35);
      }
    }
  });

  it("glides back quickly after a stop, and jumps on a big correction", () => {
    const pos = { x: 0, y: 0 };
    glide(pos, { x: 0.5, y: 0 }, 100, GLIDE_STOP_MS);
    expect(pos.x).toBeGreaterThan(0.45);
    glide(pos, { x: 20, y: 0 }, 16);
    expect(pos.x).toBe(20);
    glide(pos, { x: 20.001, y: 0 }, 16);
    expect(pos.x).toBe(20.001);
  });
});

describe("keys", () => {
  it("walks along the screen's directions, and keys that cancel cancel", () => {
    expect(keyMove(new Set())).toEqual({ x: 0, y: 0 });
    const f = TUNING.keyWalkFraction;
    expect(keyMove(new Set(["KeyW"]))).toEqual(screenToMove(0, -f));
    expect(keyMove(new Set(["ArrowDown"]))).toEqual(screenToMove(0, f));
    expect(keyMove(new Set(["KeyA", "KeyD"]))).toEqual({ x: 0, y: 0 });
    expect(keyMove(new Set(["KeyW", "ArrowUp"]))).toEqual(screenToMove(0, -f));
  });

  it("does not walk faster on a diagonal", () => {
    const m = keyMove(new Set(["KeyW", "KeyD"]));
    expect(Math.hypot(m.x, m.y)).toBeLessThanOrEqual(TUNING.keyWalkFraction + 0.1);
    const r = keyMove(new Set(["KeyW", "KeyD"]), true);
    expect(Math.hypot(r.x, r.y)).toBeLessThanOrEqual(1.1);
  });

  it("walks at a fraction of full speed, and runs flat out with Shift", () => {
    const walk = keyMove(new Set(["KeyW"]));
    expect(walk).toEqual(screenToMove(0, -TUNING.keyWalkFraction));
    expect(keyMove(new Set(["KeyW"]), true)).toEqual(screenToMove(0, -1));
    const run = keyMove(new Set(["KeyW"]), true);
    expect(Math.hypot(walk.x, walk.y)).toBeLessThan(Math.hypot(run.x, run.y));
  });
});

describe("slots: hotbar and sheet taps (d155)", () => {
  const inv = emptyInventory();
  addItem(inv, "wood", 3);
  addItem(inv, "plank", 5);
  inv[7] = { item: "gear", n: 2 };

  it("closed: a tap holds the slot, a second tap lets go, and nothing is sent", () => {
    const a = slotTap(INITIAL_UI, 0, inv);
    expect(a.ui.held).toBe(0);
    expect(a.send).toBeUndefined();
    const b = slotTap(a.ui, 0, inv);
    expect(b.ui.held).toBeNull();
    expect(b.send).toBeUndefined();
    expect(slotTap(a.ui, 1, inv).ui.held).toBe(1);
  });

  it("closed: an empty slot or a slot of the sheet is not held", () => {
    expect(slotTap(INITIAL_UI, 4, inv).ui.held).toBeNull();
    expect(slotTap(INITIAL_UI, 7, inv).ui.held).toBeNull();
  });

  it("open: tap an item, then a slot, and one move is sent", () => {
    const open = setOpen(INITIAL_UI, true);
    const a = slotTap(open, 0, inv);
    expect(a.ui.picked).toBe(0);
    expect(a.send).toBeUndefined();
    const b = slotTap(a.ui, 7, inv);
    expect(b.send).toEqual({ type: "move", from: 0, to: 7 });
    expect(b.ui.picked).toBeNull();
  });

  it("open: the highlighted item tapped again cancels, and an empty slot picks nothing", () => {
    const open = setOpen(INITIAL_UI, true);
    const a = slotTap(open, 1, inv);
    const b = slotTap(a.ui, 1, inv);
    expect(b.ui.picked).toBeNull();
    expect(b.send).toBeUndefined();
    expect(slotTap(open, 4, inv).ui.picked).toBeNull();
  });

  it("closing the sheet keeps the held slot and drops the highlight", () => {
    let ui: UiState = slotTap(INITIAL_UI, 0, inv).ui;
    ui = setOpen(ui, true);
    ui = slotTap(ui, 1, inv).ui;
    expect(ui.held).toBe(0);
    expect(ui.picked).toBe(1);
    ui = setOpen(ui, false);
    expect(ui.held).toBe(0);
    expect(ui.picked).toBeNull();
    expect(setTab(INITIAL_UI, "craft").tab).toBe("craft");
  });

  it("the sheet opens on the items, whichever tab was used last", () => {
    let ui = setTab(setOpen(INITIAL_UI, true), "craft");
    // Asking for open again, while it is open, leaves the tab alone.
    expect(setOpen(ui, true).tab).toBe("craft");
    ui = setOpen(ui, false);
    expect(setOpen(ui, true).tab).toBe("items");
  });

  it("holding is per slot: a swap, a merge or a move out keeps the held index", () => {
    const ui: UiState = { ...INITIAL_UI, held: 0 };
    // The slot now holds another item (a swap), or nothing (moved away).
    const swapped = emptyInventory();
    swapped[0] = { item: "gear", n: 1 };
    expect(reconcile(ui, swapped)).toBe(ui);
    expect(reconcile(ui, emptyInventory()).held).toBe(0);
    expect(reconcile(ui, inv)).toBe(ui);
    // A highlight whose slot was emptied is let go.
    const open: UiState = { ...ui, open: true, picked: 0 };
    expect(reconcile(open, emptyInventory())).toMatchObject({ held: 0, picked: null });
    // And the held slot can still be tapped to let go, even empty.
    expect(slotTap(ui, 0, emptyInventory()).ui.held).toBeNull();
  });

  it("lists in the crafting view only what can be made now", () => {
    const none = emptyInventory();
    expect(makeable(none)).toEqual([]);
    const wood = emptyInventory();
    addItem(wood, "wood", 1);
    expect(makeable(wood).map((r) => r.id)).toEqual(["plank"]);
    const more = emptyInventory();
    addItem(more, "iron-ore", 1);
    addItem(more, "coal", 1);
    addItem(more, "iron-plate", 2);
    expect(makeable(more).map((r) => r.id)).toEqual(["iron-plate", "gear"]);
    const mine = emptyInventory();
    addItem(mine, "plank", 5);
    addItem(mine, "gear", 5);
    expect(makeable(mine).map((r) => r.id)).toEqual(["belt", "mine", "chest"]);
  });
});

describe("touch order on the canvas", () => {
  /** A 390 x 780 world view: the stick zone is its bottom 40%, from y = 468. */
  const ZONE_TOP = 780 * (1 - STICK_ZONE);
  interface Calls {
    sticks: (StickState | null)[];
    taps: [number, number][];
    pinches: number[];
  }
  const rig = () => {
    const calls: Calls = { sticks: [], taps: [], pinches: [] };
    const host: GestureHost = {
      stick: (s) => calls.sticks.push(s),
      tap: (x, y) => calls.taps.push([x, y]),
      pinch: (f) => calls.pinches.push(f),
    };
    const g = createGestures(host);
    const down = (id: number, x: number, y: number, t = 0, control = false) =>
      g.down({ id, x, y, t, zone: y >= ZONE_TOP, control });
    return { g, calls, down };
  };

  it("1: a second finger ends a stick drag without sending a tap, and zooms", () => {
    const { g, calls, down } = rig();
    down(1, 60, 600);
    g.move(1, 110, 600);
    expect(calls.sticks.at(-1)).not.toBeNull();
    down(2, 300, 600, 50);
    expect(calls.sticks.at(-1)).toBeNull();
    g.move(2, 340, 600);
    // The thumb stood at x = 110, the second finger moved from 300 to 340: 190 px became 230.
    expect(calls.pinches.at(-1)).toBeCloseTo(230 / 190, 6);
    g.up(2, 340, 600, 100);
    g.up(1, 110, 600, 120);
    expect(calls.taps).toEqual([]);
    // The finger left on the glass does not start a stick.
    const before = calls.sticks.length;
    g.move(1, 150, 600);
    expect(calls.sticks.length).toBe(before);
  });

  it("1: a pending tap is dropped when a second finger comes down", () => {
    const { g, calls, down } = rig();
    down(1, 60, 600, 0);
    down(2, 300, 600, 10);
    g.up(1, 60, 600, 40);
    g.up(2, 300, 600, 60);
    expect(calls.taps).toEqual([]);
  });

  it("2: a touch that starts on a control is the control's own and never moves the stick", () => {
    const { g, calls, down } = rig();
    down(1, 30, 820, 0, true);
    g.move(1, 160, 700);
    g.up(1, 160, 700, 80);
    expect(g.count()).toBe(0);
    expect(calls.sticks).toEqual([]);
    expect(calls.taps).toEqual([]);
    expect(calls.pinches).toEqual([]);
  });

  it("2: a control touch does not count as a second finger", () => {
    const { g, calls, down } = rig();
    down(1, 60, 600);
    down(2, 30, 820, 10, true);
    g.move(1, 110, 600);
    expect(calls.sticks.at(-1)).not.toBeNull();
    expect(calls.pinches).toEqual([]);
  });

  it("4: past 10 px a touch in the bottom zone steers, on either side; above it is ignored", () => {
    const { g, calls, down } = rig();
    down(1, 60, 600);
    g.move(1, 60 + TAP_SLOP, 600);
    expect(calls.sticks).toEqual([]);
    g.move(1, 60 + TAP_SLOP + 2, 600);
    expect(calls.sticks.length).toBe(1);
    g.up(1, 90, 600, 900);
    expect(calls.sticks.at(-1)).toBeNull();
    expect(calls.taps).toEqual([]);

    // The right side of the zone steers too.
    down(2, 300, 600, 1000);
    g.move(2, 340, 600);
    expect(calls.sticks.at(-1)).not.toBeNull();
    g.up(2, 340, 600, 1100);
    expect(calls.sticks.at(-1)).toBeNull();
    const steered = calls.sticks.length;

    // The upper left no longer steers (it did when the left half was the zone).
    down(3, 60, ZONE_TOP - 1, 2000);
    g.move(3, 160, ZONE_TOP - 1);
    g.up(3, 160, ZONE_TOP - 1, 2100);
    expect(calls.sticks.length).toBe(steered);
    expect(calls.taps).toEqual([]);
  });

  it("4: a short still touch in the upper left is still a tap, and in the zone too", () => {
    const { g, calls, down } = rig();
    down(1, 60, 200, 0);
    g.up(1, 61, 201, 100);
    down(2, 60, 650, 1000);
    g.up(2, 60, 650, 1100);
    expect(calls.taps).toEqual([
      [61, 201],
      [60, 650],
    ]);
    expect(calls.sticks).toEqual([]);
  });

  it("4: the centre is where the touch began and stays put when the thumb passes the radius", () => {
    const { g, calls, down } = rig();
    down(1, 100, 600);
    g.move(1, 100 + STICK_RADIUS / 2, 600);
    g.move(1, 100 + STICK_RADIUS * 3, 600 - STICK_RADIUS * 2);
    g.move(1, 100 - STICK_RADIUS * 2, 700);
    for (const s of calls.sticks) {
      expect(s?.ox).toBe(100);
      expect(s?.oy).toBe(600);
    }
    // Full pull in the thumb's direction (up and to the right, then down and to the left).
    const out = calls.sticks.at(-1) as StickState;
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(1, 6);
    expect(out.x).toBeLessThan(0);
    expect(out.y).toBeGreaterThan(0);
  });

  it("the knob follows the thumb inside the ring and is clamped to its edge outside", () => {
    const at = (px: number, py: number): StickState => ({ x: 0, y: 0, ox: 100, oy: 600, px, py });
    expect(knobOffset(at(130, 600))).toEqual({ x: 30, y: 0 });
    const far = knobOffset(at(100 + 300, 600 + 400));
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(STICK_RADIUS, 6);
    expect(far.x / far.y).toBeCloseTo(300 / 400, 6);
  });

  it("4: the stick reads the pull from where the thumb landed", () => {
    const { g, calls, down } = rig();
    down(1, 60, 600);
    g.move(1, 60, 520);
    const s = calls.sticks.at(-1);
    expect(s?.x).toBeCloseTo(0, 6);
    expect(s?.y ?? 0).toBeLessThan(-0.5);
    expect(s?.ox).toBe(60);
  });

  it("6: a short still touch is a tap, a long or moved one is not", () => {
    const { g, calls, down } = rig();
    down(1, 250, 400, 0);
    g.up(1, 252, 401, 120);
    expect(calls.taps).toEqual([[252, 401]]);

    down(2, 250, 400, 1000);
    g.up(2, 250, 400, 1000 + TAP_MS + 1);
    expect(calls.taps.length).toBe(1);

    down(3, 250, 400, 2000);
    g.move(3, 250 + TAP_SLOP + 5, 400);
    g.move(3, 250, 400);
    g.up(3, 250, 400, 2050);
    expect(calls.taps.length).toBe(1);
  });

  it("a mouse click is a tap and never steers or pinches", () => {
    const { g, calls } = rig();
    g.down({ id: 9, x: 60, y: 600, t: 0, zone: true, control: false, mouse: true });
    g.move(9, 160, 600);
    g.up(9, 160, 600, 40);
    expect(calls.sticks).toEqual([]);
    expect(calls.taps).toEqual([]);
    g.down({ id: 10, x: 60, y: 600, t: 100, zone: true, control: false, mouse: true });
    g.up(10, 60, 600, 140);
    expect(calls.taps).toEqual([[60, 600]]);
  });

  it("reset ends a stick drag", () => {
    const { g, calls, down } = rig();
    down(1, 60, 600);
    g.move(1, 120, 600);
    g.reset();
    expect(calls.sticks.at(-1)).toBeNull();
    expect(g.count()).toBe(0);
  });
});

describe("tap picking (spec 1A)", () => {
  const rig = createRig(1, { seed: 7 });
  const ore = rig.find((t) => t.ore !== null) as { x: number; y: number };
  /** A tree 2 x 2 tiles in front of the ore tile: its crown is drawn over that tile. */
  const treeTile = { x: ore.x + 2, y: ore.y + 2 };
  const centred: View = { x: treeTile.x + 0.5, y: treeTile.y + 0.5, zoom: 1, w: 390, h: 780 };
  const base = toScreen(centred, treeTile.x + 0.5, treeTile.y + 0.5);
  const opaque = { w: 52, h: 66, solid: () => true };
  const tree = (sprite = opaque): Pickable => ({
    kind: "tree",
    tx: treeTile.x,
    ty: treeTile.y,
    x: base.x - 24,
    y: base.y - 54,
    zs: 1,
    sprite,
  });
  const crown = { x: base.x, y: base.y - 40 };

  it("the diamond under the crown is the ore tile behind the tree", () => {
    expect(diamondAt(centred, crown.x, crown.y)).toEqual(ore);
  });

  it("a tap on the top of a tree drawn over an ore tile picks the tree", () => {
    const pick = pickAt([tree()], centred, crown.x, crown.y);
    expect(pick).toEqual({ tx: treeTile.x, ty: treeTile.y, what: "tree" });
  });

  it("a tap on bare ground picks the diamond", () => {
    const pick = pickAt([], centred, crown.x, crown.y);
    expect(pick).toEqual({ tx: ore.x, ty: ore.y, what: "ground" });
    // ...and an ore tile there is worked on.
    expect(actionFor(rig.state, pick)).toEqual({ type: "work", x: ore.x, y: ore.y });
  });

  it("a see-through pixel of a sprite falls through to what is behind", () => {
    const hollow = { ...opaque, solid: () => false };
    expect(pickAt([tree(hollow)], centred, crown.x, crown.y).what).toBe("ground");
    // Outside the sprite's box too.
    expect(pickAt([tree()], centred, crown.x + 200, crown.y).what).toBe("ground");
  });

  it("the topmost sprite wins: the last drawn", () => {
    const behind: Pickable = { ...tree(), kind: "rock", tx: 1, ty: 1 };
    expect(pickAt([behind, tree()], centred, crown.x, crown.y).what).toBe("tree");
    expect(pickAt([tree(), behind], centred, crown.x, crown.y).what).toBe("rock");
  });

  it("only ore and trees ask for work", () => {
    const flat = rig.find((t) => t.ground === 0 && t.ore === null && !t.tree) as {
      x: number;
      y: number;
    };
    expect(actionFor(rig.state, { tx: flat.x, ty: flat.y, what: "ground" })).toBeNull();
    const t = rig.find((w) => w.tree) as { x: number; y: number };
    expect(actionFor(rig.state, { tx: t.x, ty: t.y, what: "tree" })).toEqual({
      type: "work",
      x: t.x,
      y: t.y,
    });
  });
});

describe("chat spot (d166)", () => {
  it("at 390 x 844 the chat button sits above the inventory button and covers neither it nor the hotbar", () => {
    const r = cornerRects(390, 844);
    expect(r.chat.y + r.chat.h).toBeLessThanOrEqual(r.inventory.y);
    expect(overlaps(r.chat, r.inventory)).toBe(false);
    expect(overlaps(r.chat, r.hotbar)).toBe(false);
    expect(overlaps(r.inventory, r.hotbar)).toBe(false);
    // Right above it, with the 8 px of air: bottom right, same edge.
    expect(r.inventory.y - (r.chat.y + r.chat.h)).toBe(CHAT_GAP);
    expect(r.chat.x + r.chat.w).toBe(r.inventory.x + r.inventory.w);
  });

  it("the lift is the hotbar's height plus the inventory button's plus 8 px", () => {
    expect(CHAT_LIFT).toBe(`${HOTBAR_H + INV_BTN_H + 8}px`);
    expect(CHAT_LIFT).toBe("116px");
  });

  it("the stylesheet says the same numbers, and every tap target is at least 44 px", () => {
    const css = readFileSync(new URL("./mine-or-die.css", import.meta.url), "utf8");
    const prop = (name: string) => Number(new RegExp(`${name}:\\s*(\\d+)px`).exec(css)?.[1]);
    expect(prop("--mod-hotbar")).toBe(HOTBAR_H);
    expect(prop("--mod-btn-h")).toBe(INV_BTN_H);
    expect(prop("--mod-btn-w")).toBe(INV_BTN_W);
    expect(INV_BTN_H).toBeGreaterThanOrEqual(44);
    expect(css).toContain("overscroll-behavior: none");
    expect(css).toContain("env(safe-area-inset-bottom");
    const minimums = [...css.matchAll(/min-(?:width|height):\s*(\d+)px/g)].map((m) => Number(m[1]));
    expect(minimums.length).toBeGreaterThan(0);
    expect(Math.min(...minimums.filter((v) => v < 100))).toBeGreaterThanOrEqual(44);
  });
});
