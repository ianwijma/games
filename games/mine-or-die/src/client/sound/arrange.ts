/**
 * What plays when: which tune a moment of the day has (d110), and the order of its sections. A tune
 * plays for up to 50 minutes, so its sections change order, parts drop out and now and then there is
 * half a minute of near silence. All of it follows from the day number and the day clock alone, so
 * music goes on in the right place after a pause or a reload.
 */
import { barSeconds, type Part, TUNE_NAMES, TUNES, type Tune, type TuneName } from "./tunes";

export interface Phase {
  tune: TuneName;
  /** Seconds of the day clock. */
  start: number;
  end: number;
}

/** The morning and the last minutes: 15% of the day each, 3 to 5 minutes. */
export function phasesOf(dayMinutes: number): readonly Phase[] {
  const day = dayMinutes * 60;
  const edge = Math.min(300, Math.max(180, day * 0.15));
  return [
    { tune: "morning", start: 0, end: edge },
    { tune: "busy", start: edge, end: day - edge },
    { tune: "last", start: day - edge, end: day },
  ];
}

export function phaseAt(dayMinutes: number, seconds: number): Phase {
  const phases = phasesOf(dayMinutes);
  return (phases.find((p) => seconds < p.end) ?? phases[2]) as Phase;
}

/** A stretch of whole bars. */
export interface Block {
  /** Seconds from the start of the phase. */
  at: number;
  seconds: number;
  /** Null: silence. */
  section: string | null;
  parts: readonly Part[];
  /** A part of the tune's level. */
  level: number;
}

/** A corner of a level line: `level` at `at` seconds of the phase. */
export interface Point {
  at: number;
  level: number;
}

/**
 * How loud the band (lead, arp, drums) and the bass are over a phase (d323): straight lines
 * between the points, flat before the first and after the last. A change fades over `fade` seconds
 * on its louder side: out before a rest begins, in after it ends. It follows from the blocks alone,
 * so music that starts halfway a fade starts at the right level.
 */
export function levelsOf(blocks: readonly Block[], fade: number): { band: Point[]; bass: Point[] } {
  const line = (of: (block: Block) => number): Point[] => {
    let level = blocks[0] ? of(blocks[0]) : 0;
    const points: Point[] = [{ at: 0, level }];
    for (const block of blocks) {
      const next = of(block);
      if (next === level) continue;
      const start = next < level ? block.at - fade : block.at;
      points.push({ at: start, level }, { at: start + fade, level: next });
      level = next;
    }
    return points;
  };
  return {
    band: line((b) => (b.parts.some((p) => p !== "bass") ? b.level : 0)),
    bass: line((b) => (b.parts.includes("bass") ? b.level : 0)),
  };
}

/** The level of a line at `at` seconds. */
export function levelAt(points: readonly Point[], at: number): number {
  let before = points[0];
  for (const point of points) {
    if (point.at > at) {
      if (!before || point.at === before.at) return point.level;
      const part = Math.max(0, (at - before.at) / (point.at - before.at));
      return before.level + (point.level - before.level) * part;
    }
    before = point;
  }
  return before?.level ?? 0;
}

const ALL: readonly Part[] = ["lead", "arp", "bass", "drums"];
/** Who plays in a varied section: half of the time the whole band. */
const CASTS: readonly (readonly Part[])[] = [
  ALL,
  ALL,
  ALL,
  ["lead", "bass", "drums"],
  ["arp", "bass", "drums"],
  ["lead", "arp", "bass"],
];
const REST_BARS = 16;

/** A small seeded generator, 0 to 1. */
function randomOf(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The blocks of `name` on day `day`, enough for `seconds`. The tune is first heard as it was
 * written; after that no section and no thinned-out cast comes twice in a row.
 */
export function arrange(name: TuneName, day: number, seconds: number): Block[] {
  const tune: Tune = TUNES[name];
  const random = randomOf(day * 7919 + TUNE_NAMES.indexOf(name) * 104729 + 1);
  const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)] as T;
  const names = Object.keys(tune.sections);
  const bar = barSeconds(tune);
  const blocks: Block[] = [];
  let at = 0;
  let last = "";
  let thin = false;
  let sinceRest = 0;
  let rests = day;
  const add = (section: string | null, bars: number, parts: readonly Part[], level: number) => {
    blocks.push({ at, seconds: bars * bar, section, parts, level });
    at += bars * bar;
  };
  for (let i = 0; at < seconds; i++) {
    if (tune.restEvery > 0 && sinceRest === tune.restEvery) {
      sinceRest = 0;
      // In turn: a soft bass alone, and nothing at all.
      rests++;
      if (rests % 2 === 0) add(null, REST_BARS, [], 0);
      else {
        const quiet = pick(names.filter((n) => n !== last));
        for (let n = 0; n < 2; n++) add(quiet, REST_BARS / 2, ["bass"], 0.6);
        last = quiet;
      }
      thin = true;
      continue;
    }
    const written = tune.order[i];
    const section = written ?? pick(names.filter((n) => n !== last));
    const parts: readonly Part[] = written || thin ? ALL : pick(CASTS);
    add(section, tune.sections[section]?.chords.length ?? 0, parts, 1);
    last = section;
    thin = parts.length < ALL.length;
    sinceRest++;
  }
  return blocks;
}
