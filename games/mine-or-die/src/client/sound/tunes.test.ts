/** The tunes as data: every bar parses, stays on the white keys and the lead stays in its range. */
import { describe, expect, it } from "vitest";
import { barSeconds, midiOf, scoreOf, TUNE_NAMES, TUNES } from "./tunes";

const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
const EPS = 1e-6;

const sections = TUNE_NAMES.flatMap((tune) =>
  Object.keys(TUNES[tune].sections).map((name) => [tune, name] as const),
);

describe("the written tunes", () => {
  it("has the three tunes", () => {
    expect(TUNE_NAMES).toEqual(["morning", "busy", "last"]);
  });

  it.each(TUNE_NAMES)("%s: its order only names sections it has", (tune) => {
    for (const name of TUNES[tune].order) expect(TUNES[tune].sections[name]).toBeDefined();
  });

  it.each(sections)("%s / %s: every bar parses", (tune, name) => {
    const t = TUNES[tune];
    const section = t.sections[name];
    const score = scoreOf(t, name);
    expect(score.length).toBeCloseTo((section?.chords.length ?? 0) * barSeconds(t), 6);
    // A lead has a line for every bar; a bar of arp is 16 sixteenths, of bass 8 eighths.
    if (section?.lead) expect(section.lead).toHaveLength(section.chords.length);
    expect(section?.arp).toHaveLength(16);
    expect(section?.bass).toHaveLength(8);
    for (const line of section?.drums ?? []) expect(line).toHaveLength(16);
    expect(score.arp.length).toBeGreaterThan(0);
    expect(score.bass.length).toBeGreaterThan(0);
  });

  it.each(sections)("%s / %s: every note is a white key", (tune, name) => {
    const score = scoreOf(TUNES[tune], name);
    for (const note of [...score.lead, ...score.arp, ...score.bass]) {
      expect(WHITE.has(note.midi % 12), `midi ${note.midi}`).toBe(true);
    }
  });

  it.each(sections)("%s / %s: the lead stays from C4 to F5", (tune, name) => {
    for (const note of scoreOf(TUNES[tune], name).lead) {
      expect(note.midi).toBeGreaterThanOrEqual(midiOf("C4"));
      expect(note.midi).toBeLessThanOrEqual(midiOf("F5"));
    }
  });

  it.each(sections)("%s / %s: every note ends inside its section", (tune, name) => {
    const score = scoreOf(TUNES[tune], name);
    for (const note of [...score.lead, ...score.arp, ...score.bass]) {
      expect(note.at).toBeGreaterThanOrEqual(0);
      expect(note.dur).toBeGreaterThan(0);
      expect(note.at + note.dur).toBeLessThanOrEqual(score.length + EPS);
    }
    for (const hit of score.drums) {
      expect(hit.at).toBeGreaterThanOrEqual(0);
      expect(hit.at).toBeLessThan(score.length);
    }
  });

  it("one note at a time in the arpeggio and the bass", () => {
    for (const [tune, name] of sections) {
      const score = scoreOf(TUNES[tune], name);
      for (const voice of [score.arp, score.bass]) {
        for (let i = 1; i < voice.length; i++) {
          const before = voice[i - 1];
          const note = voice[i];
          if (before && note) expect(before.at + before.dur).toBeLessThanOrEqual(note.at + EPS);
        }
      }
    }
  });

  it("a note name outside the white keys is refused", () => {
    expect(() => midiOf("C#4")).toThrow();
    expect(() => midiOf("H4")).toThrow();
    expect(midiOf("A4")).toBe(69);
  });
});
