/** The terminals that are about the ships themselves: where they fish from, where they are built and where they end, and the white ones. */
import { clamp } from "../num";
import { PARKING, PATH, SPORT, type SpotName } from "../types";
import type { Berth } from "./berth";
import { gates, masts, moor } from "./quayside";

/** A small basin with trawlers, a market hall and places to eat. */
export function fish(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  const reach = clamp(deep * 0.48, 34, 90);
  const [s0, s1] = [26, Math.min(long - 26, 26 + 170)];
  if (b.clear(s0, s1, 2, reach)) {
    b.basin(s0, s1, reach);
    for (let s = s0 + 7; s < s1 - 5; s += 8.5) {
      if (rng.next() < 0.7 * life) b.put("trawler", s, reach - 15, "inland", 1);
    }
    for (let q = 8; q < reach - 34; q += 26) {
      for (const s of [s0 + 6, s1 - 6]) if (rng.next() < 0.6) b.put("trawler", s, q + 12, "sea", 1);
    }
  }
  for (let s = 60; s + 30 < long; s += 70) b.put("hall", s, reach + 24, "along", 13);
  for (let s = 20; s < long - 14; s += 7) {
    const roll = rng.next();
    if (roll < 0.34) b.put("crate", s, reach + 6, "along", 1);
    else if (roll < 0.5) b.put("stall", s, reach + 7, "along", 1.6);
    else if (roll < 0.6) b.put("trash", s, reach + 6, "along", 1);
  }
  const back = reach + 48;
  for (let s = 30; s < long - 20 && back < deep - 10; s += 44) {
    if (!b.put("kiosk", s, back, "inland", 3)) continue;
    for (let i = 0; i < 5; i++) {
      const [u, v] = [s + rng.range(-10, 10), back + rng.range(5, 12)];
      if (b.put("table", u, v, "along", 1.4)) b.put("parasol", u, v, "along", 1);
    }
  }
  masts(b, reach + 12, deep, 80);
  b.border([long * 0.3, long * 0.75], false);
}

/** A dry dock with a hull in it, a portal crane over it, and halls full of sparks. */
export function shipyard(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  const reach = Math.min(deep - 34, 132);
  const docks = long > 330 ? 2 : 1;
  for (let k = 0; k < docks; k++) {
    const mid = 48 + k * 96;
    if (!b.clear(mid - 14, mid + 14, 2, reach)) continue;
    b.basin(mid - 14, mid + 14, reach);
    if (reach > 118 && rng.next() < life) b.put("ship", mid, reach / 2 + 8, "inland", 1);
    else if (rng.next() < life) b.put("barge", mid, reach / 2, "inland", 1);
    b.put("goliath", mid, reach * rng.range(0.3, 0.7), "inland", 6);
  }
  const from = 48 + (docks - 1) * 96 + 44;
  for (let s = from + 32; s + 32 < long; s += 68) {
    for (let q = 30; q + 16 < deep - 8; q += 36) b.put("hall", s, q, "along", 13);
  }
  for (let i = 0; i < 40 * life; i++) {
    const name = (["pipes", "pallet", "barrel", "spool", "crate"] as const)[rng.int(5)] as SpotName;
    b.put(
      name,
      rng.range(8, long - 8),
      rng.range(6, deep - 8),
      rng.next() < 0.5 ? "along" : "inland",
      2.4,
    );
  }
  b.put("crane", 48 + 28, reach * 0.4, "along", 3);
  masts(b, 16, deep, 84);
  gates(b, deep, 1, false);
}

export function scrapyard(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.dirt);
  b.ground(4, long - 4, 0, 14, PATH.quay);
  moor(b, [["barge", 44, 5]], life);
  for (let q = 30; q + 12 < deep - 12; q += 34) {
    for (let s = 24; s < long - 20; s += 32) {
      const roll = rng.next();
      if (roll < 0.62) b.put("scrap", s, q, "along", 12);
      else {
        for (let i = 0; i < 8 * life; i++) {
          b.put("wreck", s + rng.range(-13, 13), q + rng.range(-11, 11), "along", 2.4);
        }
      }
    }
  }
  b.put("digger", long * 0.4, 18, "sea", 3);
  b.put("digger", long * 0.7, 20, "along", 3);
  gates(b, deep, 1);
}

/** The clean end of the port: a white ship, a glass hall, taxis and palms. */
export function cruise(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.paved);
  if (b.clear(20, 206, -32, -4) && rng.next() < life * 1.4) b.put("cruiser", 112, -17, "along", 1);
  for (let s = 60; s + 30 < Math.min(long, 260); s += 66) b.put("hall", s, 26, "along", 13);
  for (let s = 10; s < long - 6; s += 12) {
    b.put(rng.next() < 0.6 ? "palm" : "planter", s, 46, "along", 1.6);
    if (rng.next() < 0.3) b.put("bench", s + 5, 8, "along", 1);
  }
  const rows = clamp(Math.floor((deep - 66) / PARKING.row), 0, 5);
  if (rows > 0) {
    const [s0, wide] = [18, Math.floor((long - 44) / PARKING.wide) * PARKING.wide];
    const deepPark = rows * PARKING.row;
    b.ground(s0 - 4, s0 + wide + 4, 52, 56 + deepPark, PATH.lot);
    b.lines(s0 + wide / 2, 54 + deepPark / 2, wide, deepPark, SPORT.parking);
    for (let r = 0; r < rows; r++) {
      for (let s = s0 + PARKING.wide / 2; s < s0 + wide; s += PARKING.wide) {
        for (const q of [PARKING.place / 2, PARKING.row - PARKING.place / 2]) {
          if (rng.next() < 0.5) b.put("car", s, 54 + r * PARKING.row + q, "inland", 1);
        }
      }
    }
  }
  masts(b, 50, deep, 70);
  b.border([long * 0.25, long * 0.7], false);
}
