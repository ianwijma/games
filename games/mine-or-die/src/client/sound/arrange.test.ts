/** Which tune when, and the order of sections of a day. */
import { describe, expect, it } from "vitest";
import { arrange, type Block, levelAt, levelsOf, phaseAt, phasesOf } from "./arrange";
import { barSeconds, TUNE_NAMES, TUNES } from "./tunes";

const DAYS = Array.from({ length: 20 }, (_, i) => i + 1);
/** Long enough for the busy tune of a 60 minute day. */
const LONG = 3000;

const names = (blocks: readonly Block[]): (string | null)[] => blocks.map((b) => b.section);

/** The blocks of a rest: silence, or a soft bass in two halves. */
const isRest = (b: Block): boolean => b.section === null || b.level < 1;

describe("phases of a day", () => {
  it.each([
    [10, 180, 420],
    [30, 270, 1530],
    [60, 300, 3300],
  ])("%i minutes: morning, busy, last", (minutes, edge, lastAt) => {
    const phases = phasesOf(minutes);
    expect(phases.map((p) => p.tune)).toEqual(["morning", "busy", "last"]);
    expect(phases[0]).toMatchObject({ start: 0, end: edge });
    expect(phases[1]).toMatchObject({ start: edge, end: lastAt });
    expect(phases[2]).toMatchObject({ start: lastAt, end: minutes * 60 });
  });

  it("the outer phases are 3 to 5 minutes, a part of the day in between", () => {
    for (const minutes of [10, 20, 30, 45, 60]) {
      const [first, , last] = phasesOf(minutes);
      expect(first && first.end - first.start).toBeGreaterThanOrEqual(180);
      expect(first && first.end - first.start).toBeLessThanOrEqual(300);
      expect(last && last.end - last.start).toBeGreaterThanOrEqual(180);
      expect(last && last.end - last.start).toBeLessThanOrEqual(300);
    }
  });

  it("phaseAt follows the day clock, also past the end", () => {
    expect(phaseAt(30, 0).tune).toBe("morning");
    expect(phaseAt(30, 269.9).tune).toBe("morning");
    expect(phaseAt(30, 270).tune).toBe("busy");
    expect(phaseAt(30, 1529).tune).toBe("busy");
    expect(phaseAt(30, 1530).tune).toBe("last");
    expect(phaseAt(30, 99999).tune).toBe("last");
  });
});

describe("the sections of a day", () => {
  it("the same day gives the same blocks", () => {
    for (const tune of TUNE_NAMES) {
      expect(arrange(tune, 4, LONG)).toEqual(arrange(tune, 4, LONG));
    }
  });

  it("another day another order", () => {
    for (const tune of TUNE_NAMES) {
      const orders = new Set(DAYS.map((day) => names(arrange(tune, day, LONG)).join()));
      expect(orders.size, tune).toBeGreaterThan(1);
    }
  });

  it("is first heard as it was written", () => {
    for (const tune of TUNE_NAMES) {
      const written = TUNES[tune].order;
      for (const day of DAYS) {
        const blocks = arrange(tune, day, LONG);
        expect(names(blocks).slice(0, written.length), `${tune} day ${day}`).toEqual(written);
        for (const b of blocks.slice(0, written.length)) {
          expect(b.parts).toEqual(["lead", "arp", "bass", "drums"]);
          expect(b.level).toBe(1);
        }
      }
    }
  });

  it("no section comes twice in a row", () => {
    for (const tune of TUNE_NAMES) {
      for (const day of DAYS) {
        // The two halves of a soft rest are one section.
        const sequence: string[] = [];
        for (const b of arrange(tune, day, LONG)) {
          if (b.section === null) continue;
          if (isRest(b) && sequence[sequence.length - 1] === b.section) continue;
          sequence.push(b.section);
        }
        for (let i = 1; i < sequence.length; i++) {
          expect(sequence[i], `${tune} day ${day} at ${i}`).not.toBe(sequence[i - 1]);
        }
      }
    }
  });

  it("a rest of 16 bars comes after every 9 sections of the busy tune, and nowhere else", () => {
    const bar = barSeconds(TUNES.busy);
    for (const day of DAYS) {
      const blocks = arrange("busy", day, LONG);
      /** Bars of each rest, and the sections before each. */
      const rests: number[] = [];
      const between: number[] = [];
      let sections = 0;
      let open = 0;
      for (const b of blocks) {
        if (isRest(b)) {
          if (open === 0) {
            between.push(sections);
            sections = 0;
          }
          open += b.seconds;
        } else {
          if (open > 0) rests.push(open / bar);
          open = 0;
          sections++;
        }
      }
      if (open > 0) rests.push(open / bar);
      expect(rests.length, `day ${day}`).toBeGreaterThan(0);
      for (const bars of rests) expect(bars).toBeCloseTo(16, 6);
      for (const count of between) expect(count).toBe(9);
    }
    for (const tune of ["morning", "last"] as const) {
      expect(arrange(tune, 3, LONG).some(isRest)).toBe(false);
    }
  });

  it("alternates a soft bass and silence for its rests", () => {
    const kinds = new Set<string>();
    for (const day of DAYS) {
      for (const b of arrange("busy", day, LONG)) {
        if (isRest(b)) kinds.add(b.section === null ? "silence" : "bass");
      }
    }
    expect([...kinds].sort()).toEqual(["bass", "silence"]);
  });

  it("fades into and out of every rest, and never jumps", () => {
    const fade = 5;
    for (const day of DAYS) {
      const blocks = arrange("busy", day, LONG);
      const { band, bass } = levelsOf(blocks, fade);
      for (const line of [band, bass]) {
        let before = levelAt(line, 0);
        for (let at = 0.1; at < LONG; at += 0.1) {
          const level = levelAt(line, at);
          // A whole fade from 1 to 0 in `fade` seconds is the steepest there is.
          expect(Math.abs(level - before)).toBeLessThanOrEqual(0.1 / fade + 1e-6);
          before = level;
        }
      }
      for (const b of blocks.filter(isRest)) {
        const middle = b.at + b.seconds / 2;
        expect(levelAt(band, middle)).toBe(0);
        expect(levelAt(bass, middle)).toBeCloseTo(b.level, 6);
      }
      const first = blocks.find(isRest) as Block;
      expect(levelAt(band, first.at - fade / 2)).toBeCloseTo(0.5, 6);
      expect(levelAt(band, first.at)).toBeCloseTo(0, 6);
    }
  });

  it("blocks join up, are whole bars and cover the phase", () => {
    for (const tune of TUNE_NAMES) {
      const bar = barSeconds(TUNES[tune]);
      for (const day of DAYS) {
        for (const seconds of [60, 270, 1260, LONG]) {
          const blocks = arrange(tune, day, seconds);
          let at = 0;
          for (const b of blocks) {
            expect(b.at).toBeCloseTo(at, 6);
            expect(b.seconds / bar).toBeCloseTo(Math.round(b.seconds / bar), 6);
            expect(b.seconds).toBeGreaterThan(0);
            at += b.seconds;
          }
          expect(at).toBeGreaterThanOrEqual(seconds);
          // Nothing much past what is needed: a rest may run on, whole.
          expect(blocks[blocks.length - 1]?.at).toBeLessThan(seconds + 8 * bar);
        }
      }
    }
  });
});
