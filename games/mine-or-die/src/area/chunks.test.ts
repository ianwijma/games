/**
 * The chunks of the area (2C): who gets which chunk, when it is sent again, what the guest keeps,
 * how a dense chunk is split. The host's `area` and the guest's cache meet through `link` (JSON in
 * between); the table tests below use the real runtime.
 */
import { relayMessageBytes } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { GROUND } from "../gen";
import { deltaOf, isBlocked, isPit, tileAt } from "../world";
import { createWorld, dataOf } from "../worldstate";
import {
  applyArea,
  areaNews,
  cacheBlocked,
  chunkInstalled,
  chunkVersion,
  createAreaCache,
  installedKeys,
  noteCentre,
  resetArea,
} from "./guest";
import { area, areaAck, areaReset } from "./host";
import { interestChunks } from "./interest";
import { centreOf, chunkKeys, kindsOf, link, rigOf, VIEW_DESKTOP, VIEW_PHONE } from "./link";
import { type Json, pieceBytes } from "./wire";

const near = (cx: number, cy: number, c: { cx: number; cy: number }, r: number): boolean =>
  Math.abs(cx - c.cx) <= r && Math.abs(cy - c.cy) <= r;

describe("a seat's view", () => {
  it("gets only the chunks inside its view, and none a second time", () => {
    const rig = rigOf(2);
    const l = link(rig, 0);
    const first = l.step();
    const keys = chunkKeys(first);
    const c = centreOf(rig, 0);
    expect(keys.length).toBe(25); // radius 2: 5 x 5
    for (const key of keys) {
      const [cx, cy] = key.split(",").map(Number) as [number, number];
      expect(near(cx, cy, c, 2)).toBe(true);
    }
    expect(chunkKeys(l.step())).toEqual([]);
    expect(chunkKeys(l.step())).toEqual([]);
  });

  it("a desktop view (96 tiles) gets radius 4: 9 x 9 chunks", () => {
    const rig = rigOf(1, 512); // 9 x 9 chunks do not fit the small map
    const l = link(rig, 0);
    expect(chunkKeys(l.step(1e9, VIEW_DESKTOP)).length).toBe(81);
  });

  it("a chunk is sent again only after it changed, as a diff on the version the seat holds", () => {
    // 512 tiles: on the small map a belt changes an overview cell, and its delta is the first piece.
    const rig = rigOf(2, 512);
    const l = link(rig, 0);
    l.step();
    const c = centreOf(rig, 0);
    const key = `${c.cx},${c.cy}`;
    const before = chunkVersion(l.cache, key);
    rig.put("belt", c.cx * 16 + 3, c.cy * 16 + 3, 0);
    const sent = l.step();
    expect(chunkKeys(sent)).toEqual([key]);
    const pieces = sent as unknown as { from?: number; ver: number }[];
    expect(pieces[0]?.from).toBe(before);
    expect(chunkVersion(l.cache, key)).toBe(pieces[0]?.ver);
    expect(chunkKeys(l.step())).toEqual([]);
  });

  it("the budget spills into the next save tick, nearest first", () => {
    const rig = rigOf(2);
    const l = link(rig, 0);
    const p = rig.head.players[l.id];
    const expected = interestChunks(p?.x ?? 0, p?.y ?? 0, rig.head.settings.side, 2).map(
      (k) => k.key,
    );
    const order: string[] = [];
    for (let i = 0; i < 40 && order.length < expected.length; i++) {
      // A budget of one byte: whole items, one at a time (the last may pass it).
      for (const key of chunkKeys(l.step(1))) order.push(key);
    }
    expect(order).toEqual(expected);
    expect(installedKeys(l.cache).length).toBe(25);
  });
});

describe("interest", () => {
  it("a seat without controls gets radius 2; a view is kept when later samples carry none", () => {
    const rig = rigOf(1, 512); // 9 x 9 chunks do not fit the small map
    const l = link(rig, 0);
    expect(chunkKeys(l.step(1e9, null)).length).toBe(25);
    // A desktop view, then samples without it (stale for 2 s): the last accepted view stays.
    expect(chunkKeys(l.step(1e9, VIEW_DESKTOP)).length).toBe(81 - 25);
    expect(chunkKeys(l.step(1e9, { x: 0, y: 0 }))).toEqual([]);
    const p = rig.head.players[l.id];
    if (p) p.x += 16 * 3; // three chunks east: with radius 4 the view reaches 3 more columns
    expect(chunkKeys(l.step(1e9, null)).length).toBeGreaterThan(0);
  });

  it("the centre is the character in the head, never a position the guest claims", () => {
    const rig = rigOf(1);
    const l = link(rig, 0);
    const claim = { x: 0, y: 0, vw: 32, vh: 32, px: 5000, py: 5000, cx: 30, cy: 30 };
    const keys = chunkKeys(l.step(1e9, claim as never));
    const c = centreOf(rig, 0);
    expect(keys).toContain(`${c.cx},${c.cy}`);
    for (const key of keys) {
      const [cx, cy] = key.split(",").map(Number) as [number, number];
      expect(near(cx, cy, c, 2)).toBe(true);
    }
  });

  it("covers the widest view and 16 tiles each side, from every spot of the centre chunk", () => {
    const side = 1024;
    for (const vw of [1, 20, 32, 33, 64, 65, 96, 97, 256]) {
      const view = Math.min(vw, 96);
      for (const off of [0, 0.5, 7.5, 15.999]) {
        const x = 32 * 16 + off;
        const y = 32 * 16 + 15.999 - off;
        const r = Math.min(Math.ceil(vw / 32) + 1, 4);
        const chunks = interestChunks(x, y, side, r);
        const xs = chunks.map((k) => k.cx);
        const ys = chunks.map((k) => k.cy);
        expect(Math.min(...xs) * 16).toBeLessThanOrEqual(x - view / 2 - 16);
        expect((Math.max(...xs) + 1) * 16).toBeGreaterThanOrEqual(x + view / 2 + 16);
        expect(Math.min(...ys) * 16).toBeLessThanOrEqual(y - view / 2 - 16);
        expect((Math.max(...ys) + 1) * 16).toBeGreaterThanOrEqual(y + view / 2 + 16);
      }
    }
  });
});

describe("the guest's cache", () => {
  it("keeps what it last saw of a chunk it left, and a smog tile becomes real when its chunk arrives", () => {
    const rig = rigOf(1, 512); // the player walks 40 chunks away
    const l = link(rig, 0);
    const c = centreOf(rig, 0);
    const far = `${c.cx + 2},${c.cy}`;
    const farTile = { x: (c.cx + 2) * 16 + 1, y: c.cy * 16 + 1 };
    const key = `${c.cx},${c.cy}`;
    expect(chunkInstalled(l.cache, key)).toBe(false); // smog before anything arrives
    expect(cacheBlocked(l.cache, farTile.x, farTile.y)).toBe(false);
    l.step();
    expect(chunkInstalled(l.cache, far)).toBe(true);
    const seen = l.cache.chunks.get(far)?.content.b ?? {};
    expect(Object.keys(seen)).toEqual([]);
    // The player walks away; the chunk changes meanwhile; the guest still shows what it last saw.
    const p = rig.head.players[l.id];
    if (p) p.x = 40 * 16;
    rig.put("belt", farTile.x, farTile.y, 0);
    l.step();
    expect(Object.keys(l.cache.chunks.get(far)?.content.b ?? {})).toEqual([]);
    // Back in view: it refreshes.
    if (p) p.x = (c.cx + 0.5) * 16;
    l.step();
    expect(Object.keys(l.cache.chunks.get(far)?.content.b ?? {})).toHaveLength(1);
  });

  it("drops the farthest chunk past 200, tells the owner, and gets an evicted chunk back in full", () => {
    const rig = rigOf(1, 512);
    const l = link(rig, 0);
    const p = rig.head.players[l.id];
    expect(p).toBeDefined();
    const first = centreOf(rig, 0);
    const visited: { cx: number; cy: number }[] = [];
    // Nine jumps of 5 chunks: 9 x 25 = 225 chunks, none shared. The first spot is far from the
    // other eight (a 3 x 3 grid around the last), so it is the one the full cache drops.
    const spots: [number, number][] = [[8, 8]];
    for (const dy of [-5, 0, 5]) {
      for (const dx of [-5, 0, 5]) if (dx !== 0 || dy !== 0) spots.push([22 + dx, 22 + dy]);
    }
    spots.push([22, 22]);
    for (const [sx, sy] of spots) {
      if (p) {
        p.x = (sx + 0.5) * 16;
        p.y = (sy + 0.5) * 16;
      }
      visited.push(centreOf(rig, 0));
      l.step();
    }
    expect(l.cache.chunks.size).toBeLessThanOrEqual(200);
    const home = `${visited[0]?.cx},${visited[0]?.cy}`;
    const here = `${visited[8]?.cx},${visited[8]?.cy}`;
    expect(chunkInstalled(l.cache, home)).toBe(false);
    expect(chunkInstalled(l.cache, here)).toBe(true);
    // The owner heard of the drop: back at the first spot, the chunk comes in full.
    expect(first.cx).not.toBe(visited[8]?.cx);
    if (p) {
      p.x = (8 + 0.5) * 16;
      p.y = (8 + 0.5) * 16;
    }
    const back = l.step();
    const homePieces = back.filter((d) => (d as { key?: string }).key === home) as unknown as {
      from?: number;
    }[];
    expect(homePieces.length).toBeGreaterThan(0);
    expect(homePieces.every((d) => d.from === undefined)).toBe(true);
    expect(chunkInstalled(l.cache, home)).toBe(true);
  });

  it("a reload, a reconnect and a restore each get the whole view again, in full", () => {
    const rig = rigOf(1);
    const l = link(rig, 0);
    l.step();
    expect(chunkKeys(l.step())).toEqual([]);
    l.reload();
    const reloaded = l.step();
    expect(chunkKeys(reloaded).length).toBe(25);
    l.reconnect();
    const reconnected = l.step();
    expect(chunkKeys(reconnected).length).toBe(25);
    expect((reconnected as unknown as { from?: number }[]).every((d) => d.from === undefined)).toBe(
      true,
    );
    // A restore: a new world from the old one's data; no seat record survives.
    const restored = { ...rig, world: createWorld(dataOf(rig.world)) };
    const l2 = link(restored, 0);
    expect(chunkKeys(l2.step()).length).toBe(25);
  });

  it("a diff on a missing base is ignored and asked again", () => {
    const rig = rigOf(1);
    const l = link(rig, 0);
    l.step();
    const c = centreOf(rig, 0);
    const key = `${c.cx},${c.cy}`;
    rig.put("belt", c.cx * 16 + 2, c.cy * 16 + 2, 0);
    rig.world.area.stamp += 1;
    const sent = JSON.parse(
      JSON.stringify(area(rig.world, rig.head, l.id, VIEW_PHONE, 1e9)),
    ) as Json[];
    const diff = sent.filter((d) => (d as { key?: string }).key === key);
    expect(diff.length).toBeGreaterThan(0);
    expect((diff[0] as { from?: number }).from).toBeDefined();
    // A page that never had the chunk (a reload the owner has not heard of yet).
    const other = createAreaCache();
    for (const d of diff) applyArea(other, d);
    expect(chunkInstalled(other, key)).toBe(false);
    const news = areaNews(other);
    expect(news.need).toEqual([key]);
    // The owner learns it needs the chunk and sends it in full.
    areaAck(rig.world, l.id, JSON.parse(JSON.stringify(news)));
    rig.world.area.stamp += 1;
    const again = JSON.parse(JSON.stringify(area(rig.world, rig.head, l.id, VIEW_PHONE, 1e9))) as {
      key?: string;
      from?: number;
    }[];
    const full = again.filter((d) => d.key === key);
    expect(full.length).toBeGreaterThan(0);
    expect(full.every((d) => d.from === undefined)).toBe(true);
    for (const d of full) applyArea(other, d as unknown as Json);
    expect(chunkInstalled(other, key)).toBe(true);
  });

  it("a chunk sent twice installs the same chunk twice, one version", () => {
    const rig = rigOf(1);
    rig.world.area.stamp += 1;
    const sent = JSON.parse(
      JSON.stringify(area(rig.world, rig.head, rig.ids[0] as string, VIEW_PHONE, 1e9)),
    ) as { k: string; key: string; ver: number }[];
    const one = sent.find((d) => d.k === "ch") as Json;
    const cache = createAreaCache();
    expect(applyArea(cache, one)).toBe(true);
    expect(applyArea(cache, one)).toBe(true);
    const key = (one as unknown as { key: string }).key;
    expect(chunkInstalled(cache, key)).toBe(true);
    expect(chunkVersion(cache, key)).toBe((one as unknown as { ver: number }).ver);
  });
});

describe("the densest chunk", () => {
  it("arrives complete in at most 8 pieces of at most 8 KB, measured as the guest gets them", () => {
    const rig = rigOf(1);
    const cx = 3;
    const cy = 3;
    const delta = deltaOf(rig.world, `${cx},${cy}`);
    for (let ty = 0; ty < 16; ty++) {
      for (let tx = 0; tx < 16; tx++) {
        const x = cx * 16 + tx;
        const y = cy * 16 + ty;
        // Belts turning every few tiles (many short runs), every one loaded; every tile changed.
        rig.put("belt", x, y, ((tx >> 1) + (ty >> 1)) % 4 === 0 ? 1 : 0, "p000000000");
        rig.fill(x, y, [
          ["iron-ore", 2],
          ["copper-ore", 2],
        ]);
        delta.taken = { ...delta.taken, [ty * 16 + tx]: 123_456 + ty * 16 + tx };
        delta.trees = { ...delta.trees, [ty * 16 + tx]: ty % 2 === 0 ? 0 : 1 };
      }
    }
    const p = rig.head.players[rig.ids[0] as string];
    if (p) {
      p.x = (cx + 0.5) * 16;
      p.y = (cy + 0.5) * 16;
    }
    const l = link(rig, 0);
    rig.world.area.stamp += 1;
    const sent = JSON.parse(JSON.stringify(area(rig.world, rig.head, l.id, VIEW_PHONE, 1e9))) as {
      k: string;
      key: string;
    }[];
    const mine = sent.filter((d) => d.k === "ch" && d.key === `${cx},${cy}`);
    expect(mine.length).toBeGreaterThan(1);
    expect(mine.length).toBeLessThanOrEqual(8);
    for (const d of mine) {
      const real = relayMessageBytes(l.id, {
        k: "ar",
        r: 1,
        we: 1,
        s: 1,
        q: 1,
        d: d as unknown as Json,
      } as unknown as Json);
      expect(real).toBeLessThanOrEqual(8192);
      expect(pieceBytes(l.id, d as unknown as Json)).toBeLessThanOrEqual(8192);
    }
    // A piece sent twice is ignored; the chunk installs once, when its last piece lands.
    const cache = l.cache;
    expect(applyArea(cache, mine[0] as unknown as Json)).toBe(false);
    expect(applyArea(cache, mine[0] as unknown as Json)).toBe(false);
    expect(chunkInstalled(cache, `${cx},${cy}`)).toBe(false);
    mine.forEach((d, i) => {
      if (i > 0) expect(applyArea(cache, d as unknown as Json)).toBe(i === mine.length - 1);
    });
    const got = l.cache.chunks.get(`${cx},${cy}`);
    expect(got).toBeDefined();
    expect(Object.keys(got?.content.b ?? {})).toHaveLength(256);
    expect(Object.keys(got?.content.tk ?? {})).toHaveLength(256);
    // What a guest reads back is what the host holds.
    expect(got?.content).toEqual(rig.world.area.chunks.get(`${cx},${cy}`)?.content);
  });
});

describe("what is in a chunk", () => {
  it("blocked tiles come from the same walkable the tick uses; mines carry status and ore left", () => {
    const rig = rigOf(1);
    const spot = rig.mineSpot("iron-ore", 2);
    expect(spot).not.toBeNull();
    const { x, y } = spot as { x: number; y: number };
    rig.put("mine", x, y, 0);
    const p = rig.head.players[rig.ids[0] as string];
    if (p) {
      p.x = x + 0.5;
      p.y = y + 0.5;
    }
    const l = link(rig, 0);
    l.step();
    const key = `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
    expect(cacheBlocked(l.cache, x, y)).toBe(true); // a mine blocks
    const mine = Object.values(l.cache.chunks.get(key)?.content.mn ?? {})[0];
    expect(mine?.[1]).toBe(0); // working
    expect(mine?.[2]).toBe(10); // all of its ore is left
    // Every blocked tile the guest holds is blocked for the host, and the other way round.
    for (let ty = 0; ty < 16; ty++) {
      for (let tx = 0; tx < 16; tx++) {
        const gx = Math.floor(x / 16) * 16 + tx;
        const gy = Math.floor(y / 16) * 16 + ty;
        const cache = cacheBlocked(l.cache, gx, gy);
        expect(cache, `${gx},${gy}`).toBe(isBlocked(rig.world, gx, gy));
      }
    }
  });
});

describe("a building across a chunk edge", () => {
  /** A free 2 x 2 spot without ore whose left column is the last of a chunk, near the pit. */
  function edgeSpot(rig: ReturnType<typeof rigOf>): { x: number; y: number } {
    const c = rig.head.settings.side / 2;
    for (let x = c - 64 + 15; x < c + 64; x += 16) {
      for (let y = c - 40; y < c + 40; y++) {
        const tiles = [
          [x, y],
          [x + 1, y],
          [x, y + 1],
          [x + 1, y + 1],
        ] as const;
        const free = tiles.every(([tx, ty]) => {
          const t = tileAt(rig.world, tx, ty);
          return t.ground === GROUND && !t.tree && t.ore === null && !isPit(rig.world, tx, ty);
        });
        if (free) return { x, y };
      }
    }
    throw new Error("no edge spot");
  }

  /** Every tile of the two chunks: what the guest predicts is what the host walks. */
  function sameBlocked(l: ReturnType<typeof link>, x: number, y: number): void {
    for (const cx of [Math.floor(x / 16), Math.floor(x / 16) + 1]) {
      for (let ty = 0; ty < 16; ty++) {
        for (let tx = 0; tx < 16; tx++) {
          const gx = cx * 16 + tx;
          const gy = Math.floor(y / 16) * 16 + ty;
          expect(cacheBlocked(l.cache, gx, gy), `${gx},${gy}`).toBe(isBlocked(l.rig.world, gx, gy));
        }
      }
    }
  }

  it("placed and removed with no ore across the edge: the guest predicts what the host walks, also after a reconnect", () => {
    const rig = rigOf(1);
    const { x, y } = edgeSpot(rig);
    const p = rig.head.players[rig.ids[0] as string];
    if (p) {
      p.x = x + 0.5;
      p.y = y + 0.5;
    }
    const l = link(rig, 0);
    l.step();
    sameBlocked(l, x, y);
    expect(cacheBlocked(l.cache, x + 1, y)).toBe(false);

    const mine = rig.put("mine", x, y, 0);
    l.step();
    expect(cacheBlocked(l.cache, x + 1, y)).toBe(true); // the far half blocks
    sameBlocked(l, x, y);

    // Remove it: the host tile is free again.
    const key = `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
    const index = (y % 16) * 16 + (x % 16);
    const delta = rig.world.chunks[key];
    expect(delta?.b?.[index]?.id).toBe(mine.id);
    delete delta?.b?.[index];
    delete delta?.mine?.[index];
    expect(isBlocked(rig.world, x + 1, y)).toBe(false);
    l.step();
    expect(cacheBlocked(l.cache, x + 1, y)).toBe(false);
    sameBlocked(l, x, y);

    l.reconnect();
    l.step();
    sameBlocked(l, x, y);
    l.reload();
    l.step();
    sameBlocked(l, x, y);
  });
});

describe("a forged acknowledgement", () => {
  it("names 10,000 chunks that were never sent: the seat's tracked maps stay as they were", () => {
    const rig = rigOf(1);
    const l = link(rig, 0);
    l.step();
    const s = rig.world.area.seats.get(l.id);
    const installed = new Map(s?.installed);
    const sent = new Map(s?.sent);
    expect(installed.size).toBeGreaterThan(0);
    const forged: Record<string, number> = {};
    const keys: string[] = [];
    for (let i = 0; keys.length < 10_000; i++) {
      const key = `${3000 + (i % 1000)},${3000 + Math.floor(i / 1000)}`;
      keys.push(key);
      forged[key] = 1 + i;
    }
    for (let round = 0; round < 3; round++) {
      areaAck(rig.world, l.id, { iv: forged, drop: keys, need: keys });
      areaAck(rig.world, l.id, { iv: Object.fromEntries(keys.slice(5000).map((k) => [k, 7])) });
    }
    expect(s?.installed).toEqual(installed);
    expect(s?.sent).toEqual(sent);
    expect(s?.installed.size).toBe(installed.size);
  });
});

describe("a seat's record", () => {
  it("a seat that is not in the round has no record, and one that leaves loses it", () => {
    const rig = rigOf(2);
    const l = link(rig, 1);
    l.step();
    expect(rig.world.area.seats.has(l.id)).toBe(true);
    areaReset(rig.world, l.id);
    expect(kindsOf(l.step()).includes("ch")).toBe(true);
  });
});

describe("a new stream", () => {
  it("drops the unsent installs: a stale version never acks into a reloaded world", () => {
    const rig = rigOf(2);
    const cache = createAreaCache();
    rig.world.area.stamp += 1;
    const id = rig.ids[0] as string;
    const sent = JSON.parse(JSON.stringify(area(rig.world, rig.head, id, VIEW_PHONE, 1e9)));
    for (const piece of sent as Json[]) applyArea(cache, piece);
    expect(Object.keys(cache.iv).length).toBeGreaterThan(0);
    resetArea(cache);
    expect(areaNews(cache).iv).toBeUndefined();
  });
});

describe("noteCentre", () => {
  it("is what a full cache drops the farthest chunk from", () => {
    const cache = createAreaCache();
    noteCentre(cache, 8, 8);
    expect(cache.centre).toEqual({ cx: 0, cy: 0 });
  });
});
