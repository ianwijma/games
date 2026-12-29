/** Every sound and every tune: that they can be made, and that nothing of it ticks, roars or falls silent. */
import { describe, expect, test } from "vitest";
import { BAND, BASE } from "./band";
import { AT_A_GAME, BANK, GROUPS, NAMES, type SoundName } from "./bank";
import { Dice, levelAt, peakOf, RATE, Tape } from "./dsp";
import { gearAt, motorOf, type Revs, revsAt, runs, voicesOf } from "./gears";
import { FIRES } from "./motors";
import { nextCue, Radio, type Set as RadioSet, stationOf } from "./radio";
import { BARS, notesOf, STATIONS, STEPS, scoreOf } from "./songs";
import { staticOf } from "./testnoise";

const made = new Map(NAMES.map((name) => [name, BANK[name].make()]));
const clip = (name: SoundName) => made.get(name) as Float32Array;

describe("the sounds", () => {
  test.each(NAMES)("%s: as loud as it goes, and nothing in it that is no number", (name) => {
    const data = clip(name);
    expect(data.length).toBeGreaterThan(RATE * 0.02);
    expect(data.length).toBeLessThan(RATE * 12);
    expect(data.every(Number.isFinite)).toBe(true);
    expect(peakOf(data)).toBeGreaterThan(0.6);
    expect(peakOf(data)).toBeLessThanOrEqual(0.901);
    expect(BANK[name].loud).toBeGreaterThan(0);
    expect(BANK[name].loud).toBeLessThanOrEqual(1);
  });
  test("what sounds once begins and ends in silence, or it would tick", () => {
    for (const name of NAMES) {
      const data = clip(name);
      if (BANK[name].round) continue;
      expect(data[0], name).toBe(0);
      expect(Math.abs(data[data.length - 1] ?? 1), name).toBeLessThan(0.01);
    }
  });
  test("what goes round has no seam: from the last to the first is no bigger step than the others", () => {
    for (const name of NAMES) {
      const data = clip(name);
      if (!BANK[name].round) continue;
      let most = 0;
      for (let i = 1; i < data.length; i++) {
        most = Math.max(most, Math.abs((data[i] ?? 0) - (data[i - 1] ?? 0)));
      }
      expect(Math.abs((data[0] ?? 0) - (data[data.length - 1] ?? 0)), name).toBeLessThanOrEqual(
        most * 1.01,
      );
    }
  });
  test("nothing that goes on and on is like static (feedback 263 and 265)", () => {
    // What it is of noise itself, and of the rain as it was: that same noise with a few drops in it.
    const noise = new Tape(2, 5).hiss({ lasts: 2, loud: 1, pass: "high", from: 2300, hold: 9 });
    expect(staticOf(noise.data)).toBeGreaterThan(0.3);
    for (const name of NAMES) {
      if (BANK[name].round) expect(staticOf(clip(name)), name).toBeLessThan(0.04);
    }
  });
  test("the same every time, and together no more than a phone can carry", () => {
    for (const name of ["pistol", "crash", "crowd", "diesel"] as const) {
      expect(BANK[name].make()).toEqual(clip(name));
    }
    const weigh = (names: SoundName[]) =>
      names.reduce((sum, name) => sum + clip(name).length * 4, 0);
    expect(weigh(NAMES.filter((name) => !AT_A_GAME.has(name)))).toBeLessThan(30e6);
    // On top of that, but only for who sits down in a casino or an arcade.
    expect(weigh([...AT_A_GAME])).toBeLessThan(1.5e6);
  });
  test("the list to hear them one by one has all of them but the band", () => {
    const listed = GROUPS.flatMap(([, names]) => names);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed, ...Object.keys(BAND)].sort()).toEqual([...NAMES].sort());
  });
  test("noise is noise, and a level goes up, stays and falls", () => {
    const dice = new Dice(3);
    const rolls = Array.from({ length: 4000 }, () => dice.next());
    expect(rolls.reduce((a, b) => a + b) / 4000).toBeCloseTo(0.5, 1);
    expect(Math.min(...rolls)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...rolls)).toBeLessThan(1);
    const p = { lasts: 1, attack: 0.1, hold: 0.2, falls: 5 };
    expect([-1, 0, 0.05, 0.1, 0.25, 1, 2].map((t) => levelAt(p, t))).toEqual([
      ...[0, 0, 0.5, 1, 1, 0, 0],
    ]);
    expect(levelAt(p, 0.5)).toBeGreaterThan(levelAt(p, 0.8));
  });
  test("a note has the pitch that somebody asked for", () => {
    const { data } = new Tape(1).tone({ lasts: 1, loud: 1, from: 440, hold: 9 });
    let up = 0;
    for (let i = 1; i < data.length; i++) if ((data[i - 1] ?? 0) < 0 && (data[i] ?? 0) >= 0) up++;
    expect(up).toBeGreaterThan(437);
    expect(up).toBeLessThan(443);
  });
});

describe("the radio", () => {
  test("every bar of every tune is full, and every instrument plays what it can", () => {
    for (const s of STATIONS) {
      const { cues, seconds } = scoreOf(s);
      // Long enough not to get on anybody's nerves at once.
      expect(seconds, s.name).toBeGreaterThan(55);
      const beats = (s.order.split(" ").length * BARS * STEPS) / 4;
      expect(seconds).toBeCloseTo(beats * (60 / s.bpm), 5);
      expect(cues.length).toBeGreaterThan(800);
      for (const c of cues) {
        expect(c.at).toBeLessThan(seconds);
        // Twice as fast, or half as fast, is about as far as an instrument sounds like itself.
        expect(c.rate, `${s.name}: ${c.plays}`).toBeGreaterThan(0.4);
        expect(c.rate, `${s.name}: ${c.plays}`).toBeLessThan(2.5);
        expect(Math.abs(c.side)).toBeLessThanOrEqual(1);
      }
      const at = cues.map((c) => c.at);
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
  });
  test("names of notes and chords", () => {
    expect(notesOf("A4")).toEqual([69]);
    expect(notesOf("C4")).toEqual([60]);
    expect(notesOf("Bb2")).toEqual([46]);
    expect(notesOf("F#2")).toEqual([42]);
    expect(notesOf("-")).toEqual([]);
    expect(notesOf("[Am]").map((n) => n % 12)).toEqual([9, 0, 4]);
    expect(notesOf("[G7]").map((n) => n % 12)).toEqual([7, 11, 2, 5]);
    for (const n of notesOf("[Bbmaj7]")) expect(n >= 57 && n < 69).toBe(true);
    expect(() => notesOf("H2")).toThrow();
    expect(() => notesOf("[Cfoo]")).toThrow();
    expect(BASE.bass).toBeLessThan(BASE.lead);
  });
  test("some cars have it off, and every station is on somewhere", () => {
    const all = Array.from({ length: 700 }, (_, k) => stationOf(k / 700));
    for (let n = 0; n < STATIONS.length; n++) expect(all).toContain(n);
    expect(all.filter((n) => n === null).length).toBeGreaterThan(40);
  });

  /** A loudspeaker that only writes down what it hears. */
  function fake() {
    const notes: { name: string; at: number; off: boolean }[] = [];
    const set: RadioSet & { now: number | null; loud: number; played: string[] } = {
      now: 100,
      loud: 0,
      played: [],
      tune(loud) {
        set.loud = loud;
      },
      play: (name) => void set.played.push(name),
      note: (name, at) => {
        const n = { name, at, off: false };
        notes.push(n);
        return () => {
          n.off = true;
        };
      },
    };
    return { set, notes };
  }
  test("it is where the clock of the room says, for everybody the same", () => {
    const [a, b] = [fake(), fake()];
    b.set.now = 7;
    const [one, two] = [new Radio(a.set), new Radio(b.set)];
    // One gets in half a minute later than the other.
    for (let t = 0; t < 40; t += 0.05) {
      a.set.now = 100 + t;
      one.listen(2, 5000 + t);
      if (t < 30) continue;
      b.set.now = 7 + t;
      two.listen(2, 5000 + t);
    }
    const later = a.notes.filter((n) => n.at > 131 && n.at < 139).map((n) => n.at - 100);
    const other = b.notes.filter((n) => n.at > 38 && n.at < 46).map((n) => n.at - 7);
    expect(later.length).toBeGreaterThan(100);
    expect(other).toHaveLength(later.length);
    for (const [n, at] of later.entries()) expect(other[n]).toBeCloseTo(at, 4);
    expect(a.set.loud).toBe(1);
  });
  test("round the end it begins again, and nothing is played twice", () => {
    const { set, notes } = fake();
    const radio = new Radio(set);
    const { seconds, cues } = scoreOf(STATIONS[3] as (typeof STATIONS)[number]);
    for (let t = 0; t < seconds + 10; t += 0.05) {
      set.now = 100 + t;
      radio.listen(3, seconds - 5 + t);
    }
    const first = notes.filter((n) => n.at >= 105 && n.at < 105 + seconds - 0.01);
    expect(first).toHaveLength(cues.length);
    expect(nextCue(cues, -1)).toBe(0);
    expect(nextCue(cues, seconds)).toBe(cues.length);
  });
  test("another station: what was still to come is called off, and off is silence", () => {
    const { set, notes } = fake();
    const radio = new Radio(set);
    radio.listen(0, 10);
    expect(set.played).toEqual([]);
    const before = [...notes];
    expect(before.length).toBeGreaterThan(3);
    set.now = 100.1;
    radio.listen(1, 10.1);
    expect(set.played).toEqual(["dial"]);
    expect(before.filter((n) => n.at > 100.1).every((n) => n.off)).toBe(true);
    radio.listen(null, 10.2);
    expect(set.loud).toBe(0);
    expect(notes.filter((n) => n.at > 100.1).every((n) => n.off)).toBe(true);
  });
  test("without sound it waits, and after that it is on the right spot again", () => {
    const { set, notes } = fake();
    const radio = new Radio(set);
    radio.listen(0, 10);
    set.now = null;
    radio.listen(0, 60);
    const many = notes.length;
    set.now = 100.3;
    radio.listen(0, 70);
    expect(notes.length).toBeGreaterThan(many);
    expect(notes[many]?.at).toBeGreaterThanOrEqual(100.3);
  });
});

describe("engines", () => {
  const car = motorOf("sedan");
  if (!car) throw new Error("no motor");
  test("it goes up through all gears, and back down", () => {
    let [gear, most] = [0, 0];
    for (let part = 0; part <= 1; part += 0.005) {
      const next = gearAt(car, part, gear);
      expect(next - gear).toBeLessThanOrEqual(1);
      expect(next).toBeGreaterThanOrEqual(gear);
      // The needle falls when it goes up a gear.
      if (next > gear) expect(revsAt(car, part, next)).toBeLessThan(revsAt(car, part, gear));
      gear = next;
      most = Math.max(most, gear);
    }
    expect(most).toBe(4);
    for (let part = 1; part >= 0; part -= 0.005) gear = gearAt(car, part, gear);
    expect(gear).toBe(0);
  });
  test("it does not go to and fro between two gears at one speed", () => {
    for (let part = 0.02; part < 1; part += 0.01) {
      for (let g = 0; g < 5; g++) {
        const once = gearAt(car, part, g);
        expect(gearAt(car, part, once)).toBe(once);
      }
    }
  });
  test("more gas is louder and higher, and standing still with gas it roars", () => {
    const go = (v: number, gas: number) => {
      let r: Revs | undefined;
      for (let k = 0; k < 40; k++) r = runs(r, car, "sedan", v, gas, 0.05);
      return r as Revs;
    };
    const sum = (r: Revs) => voicesOf(car, r).reduce((all, v) => all + v.loud ** 2, 0);
    expect(sum(go(10, 1))).toBeGreaterThan(sum(go(10, 0)));
    expect(go(0, 1).revs).toBeGreaterThan(go(0, 0).revs);
    expect(go(5, 0).revs).toBeGreaterThan(go(0, 0).revs);
  });
  test("no engine is played much faster or slower than it was made", () => {
    const drives = ["small", "super", "bus", "tank", "bike", "scooter", "motorboat"] as const;
    for (const drive of drives) {
      const motor = motorOf(drive);
      if (!motor) throw new Error(drive);
      for (let revs = 0.12; revs <= 1; revs += 0.04) {
        const voices = voicesOf(motor, { gear: 0, revs, gas: 1 });
        const best = voices.reduce((a, b) => (a.loud > b.loud ? a : b));
        expect(best.rate, `${drive} at ${revs}`).toBeGreaterThan(0.35);
        expect(best.rate, `${drive} at ${revs}`).toBeLessThan(2.6);
        expect(FIRES[best.name]).toBeGreaterThan(0);
      }
    }
    expect(motorOf("derailed")).toBeNull();
  });
});
