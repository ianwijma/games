/// <reference types="node" />
/** Players (d165): the palette keeps its rules. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { characterColour, PALETTE, playerColour, seatColour } from "./palette";

const GROUND = "#1a1512";
/** Smallest allowed distance, in 0..255 RGB steps, from the brass and danger colours of the shell. */
const MIN_DISTANCE = 40;

const rgb = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

const distance = (a: string, b: string): number => {
  const [p, q] = [rgb(a), rgb(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/** A colour variable from the shell's stylesheet. */
function shellColour(name: string): string {
  const css = readFileSync(
    new URL("../../../packages/react/src/table.css", import.meta.url),
    "utf8",
  );
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`--${name} not found in table.css`);
  return match[1] as string;
}

describe("palette (d165)", () => {
  it("has at least 8 distinct entries", () => {
    expect(PALETTE.length).toBeGreaterThanOrEqual(8);
    expect(new Set(PALETTE.map((c) => c.toLowerCase())).size).toBe(PALETTE.length);
  });

  it("reads on the dark ground (4.5:1)", () => {
    for (const colour of PALETTE) {
      expect(contrast(colour, GROUND), colour).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps away from the brass, danger and felt colours of the shell", () => {
    for (const name of ["brass", "danger", "felt"]) {
      const reserved = shellColour(name);
      for (const colour of PALETTE) {
        expect(distance(colour, reserved), `${colour} against --${name}`).toBeGreaterThanOrEqual(
          MIN_DISTANCE,
        );
      }
    }
  });

  it("gives seats 0 to 3 four colours and seat 10 the colour of seat 0", () => {
    expect(new Set([0, 1, 2, 3].map(seatColour)).size).toBe(4);
    expect(seatColour(10)).toBe(seatColour(0));
    expect(seatColour(0)).toBe(PALETTE[0]);
  });
});

describe("a character's colour (2C, d165)", () => {
  it("is palette[n mod 10] by creation order: the first 10 differ, 0 and 10 share", () => {
    // Ids count up from 1 (the lobby's `c<seat + 1>`); the first character is order 0.
    const first = Array.from({ length: 10 }, (_, n) => characterColour(`c${n + 1}`));
    expect(new Set(first).size).toBe(10);
    expect(characterColour("c1")).toBe(PALETTE[0]);
    expect(characterColour("c11")).toBe(characterColour("c1"));
    expect(characterColour("c20")).toBe(PALETTE[9]);
    expect(characterColour("c123456")).toBe(PALETTE[5]);
  });

  it("follows the character, not the seat: a reassign or a seat change keeps it", () => {
    const round = {
      seats: ["a", "b"],
      plays: { a: { c: "c8" }, b: { c: "c2" } },
    };
    expect(playerColour(round, 0)).toBe(PALETTE[7]);
    expect(playerColour(round, 1)).toBe(PALETTE[1]);
    const swapped = { seats: ["b", "a"], plays: round.plays };
    expect(playerColour(swapped, 0)).toBe(PALETTE[1]);
    expect(playerColour(swapped, 1)).toBe(PALETTE[7]);
  });

  it("an id without a number, or a seat without a record, falls back to the seat index", () => {
    expect(characterColour("zzz", 3)).toBe(PALETTE[3]);
    expect(characterColour(undefined, 12)).toBe(PALETTE[2]);
    expect(playerColour({ seats: ["a"], plays: {} }, 0)).toBe(PALETTE[0]);
  });

  it("20 players: characters 0 and 10 share a colour, every other pair of the first 10 differs", () => {
    const round = {
      seats: Array.from({ length: 20 }, (_, i) => `p${i}`),
      plays: Object.fromEntries(
        Array.from({ length: 20 }, (_, i) => [`p${i}`, { c: `c${i + 1}` }]),
      ),
    };
    const colours = round.seats.map((_, seat) => playerColour(round, seat));
    expect(colours[0]).toBe(colours[10]);
    expect(new Set(colours).size).toBe(10);
  });
});
