/**
 * A level: a finished map in a file. It never changes, also when the map maker does.
 *
 * | Bytes | What                                                                                   |
 * | ----- | -------------------------------------------------------------------------------------- |
 * | 6     | `CODMAP`                                                                               |
 * | 1     | The version of this format                                                             |
 * | rest  | Compressed (gzip): the length of the header, the header as JSON, all lists of numbers  |
 *
 * The header has the city in it, with a note in the place of every list (`tree.ts`), and the names
 * that the numbers of the city stand for (`names.ts`). The map code is worked out again when a level
 * opens, so what comes out is the map that went in.
 */
import { codeOf } from "../map/code";
import { MAKER, type Maker, readRelease } from "../map/link";
import { findSetting, MAP_SETTINGS, type Settings, tidy } from "../map/settings";
import type { City } from "../map/types";
import { checkWords, isWhole } from "./check";
import { damaged, LevelError } from "./error";
import { LIST_NAMES, NAMES, type Names, renumber } from "./names";
import { flatten, Restorer } from "./tree";

const MAGIC = new TextEncoder().encode("CODMAP");
export const FORMAT = 1;
/** How many bytes at the start of a file say what it is. */
export const START = MAGIC.length + 1;
/** Unpacked. The default city takes 7.5 MB, so this is for one of about thirty times that size. */
export const MOST_BYTES = 256 * 1024 * 1024;
const LONGEST_NAME = 60;

export interface About {
  name: string;
  /** What the map was made with. Only to look at: the map does not follow them any more. */
  settings: Settings;
  /** For a level that was opened and is saved again: what made it, and its own lists of names. */
  maker?: Maker;
  names?: Names;
}
export interface Level extends Required<About> {
  /** The map code. */
  code: string;
  city: City;
}

type Bytes = Uint8Array<ArrayBuffer>;

/** Runs bytes through a (de)compressor. Stops as soon as more than `most` bytes come out. */
async function through(
  parts: BlobPart[],
  machine: CompressionStream | DecompressionStream,
  most: number,
): Promise<Bytes> {
  const reader = new Blob(parts).stream().pipeThrough(machine).getReader();
  const chunks: Uint8Array[] = [];
  let long = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    long += value.length;
    if (long > most) {
      // It may complain about being stopped, and nobody has to know.
      reader.cancel().catch(() => {});
      throw new LevelError("big", "This level is too big to open.");
    }
  }
  const all = new Uint8Array(long);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}

export async function packLevel(city: City, about: About): Promise<Uint8Array> {
  const { name, settings, maker = MAKER, names = NAMES } = about;
  const { generator, release } = maker;
  // Its edge is no kind of shore that a file has a name for. A land makes such a town again from its seed, so nobody has to keep one.
  if (city.islands.some((i) => i.gates)) {
    throw new LevelError(
      "missing",
      "A town in the middle of a land cannot be saved as a level. Only a map with a sea round it can.",
    );
  }
  // With the numbers it was made with, so a level that is saved again stays the same.
  const own = renumber(city, NAMES, names);
  // Something changed the map after it was made. Such a file would never open again.
  if (!isWhole(own) || codeOf(own) !== city.code) {
    throw new LevelError("damaged", "This map is not whole, so it cannot be saved. Make it again.");
  }
  const columns: Bytes[] = [];
  const tree = flatten(own, columns);
  // Without a release there is no word of it, so an older level that is saved again stays the same file.
  const made = release === null ? { generator } : { generator, release };
  const header = { name, ...made, code: city.code, settings, names, city: tree };
  const text = new TextEncoder().encode(JSON.stringify(header));
  const long = new Uint8Array(4);
  new DataView(long.buffer).setUint32(0, text.length, true);
  const parts = [long, text, ...columns];
  if (parts.reduce((sum, p) => sum + p.length, 0) > MOST_BYTES) {
    throw new LevelError("big", "This map is too big for a level file.");
  }
  const packed = await through(parts, new CompressionStream("gzip"), Infinity);
  const file = new Uint8Array(START + packed.length);
  file.set(MAGIC);
  file[MAGIC.length] = FORMAT;
  file.set(packed, START);
  return file;
}

/** Throws when these first bytes are not those of a level that this version can open. */
export function checkStart(bytes: Uint8Array) {
  if (bytes.length < START || MAGIC.some((b, i) => bytes[i] !== b)) {
    throw new LevelError("other", "This is not a Crime or Die level.");
  }
  if ((bytes[MAGIC.length] as number) > FORMAT) {
    throw new LevelError(
      "newer",
      "This level was made by a newer version of the game. Reload the page to get that version.",
    );
  }
  if (bytes[MAGIC.length] !== FORMAT) throw damaged();
}

const isText = (v: unknown): v is string => typeof v === "string";
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Lists that the first levels do not have yet. Nothing in those levels needs them. */
const LATER: ReadonlySet<string> = new Set(["trainLook"]);

function readNames(raw: unknown): Names {
  if (!isObject(raw)) throw damaged();
  const all: Record<string, readonly string[]> = {};
  for (const list of LIST_NAMES) {
    const names = raw[list] ?? (LATER.has(list) ? [] : null);
    if (!Array.isArray(names) || !names.every(isText)) throw damaged();
    all[list] = names;
  }
  return all as Names;
}

/** Settings that are gone are left out. Those that are new since then get their default. */
function readSettings(raw: unknown): Settings {
  if (!isObject(raw)) throw damaged();
  const settings: Settings = Object.fromEntries(MAP_SETTINGS.map((s) => [s.name, s.value]));
  for (const [name, value] of Object.entries(raw)) {
    const setting = findSetting(name);
    if (setting) settings[name] = tidy(setting, value);
  }
  return settings;
}

/** `now` are the lists of names of this version. */
function read(bytes: Uint8Array, now: Names): Level {
  if (bytes.length < 4) throw damaged();
  const long = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  if (long > bytes.length - 4) throw damaged();
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(4, 4 + long));
  const header: unknown = JSON.parse(text);
  if (!isObject(header)) throw damaged();
  const { name, generator, code } = header;
  if (!isText(name) || typeof generator !== "number" || !isText(code)) throw damaged();
  const names = readNames(header.names);
  const settings = readSettings(header.settings);
  const restorer = new Restorer(bytes.subarray(4 + long));
  const saved = restorer.restore(header.city) as City;
  if (!restorer.done) throw damaged();
  // On the numbers as they were saved, so before they change into those of this version.
  if (!isWhole(saved) || saved.code !== code || codeOf(saved) !== code) throw damaged();
  const city = renumber(saved, names, now);
  checkWords(city);
  const maker = { generator, release: readRelease(header.release) };
  return { name: name.slice(0, LONGEST_NAME), settings, maker, names, code, city };
}

/** Always a level or a `LevelError`, whatever is in the file. The options are for tests. */
export async function openLevel(
  bytes: Uint8Array,
  { names = NAMES, most = MOST_BYTES }: { names?: Names; most?: number } = {},
): Promise<Level> {
  checkStart(bytes);
  try {
    const packed = bytes.slice(START) as Bytes;
    return read(await through([packed], new DecompressionStream("gzip"), most), names);
  } catch (error) {
    throw error instanceof LevelError ? error : damaged(error);
  }
}

/** A name for the file. Without what some system does not allow in one. */
export const levelFile = (name: string): string =>
  `${name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, "-").replace(/^[\s.]+|[\s.]+$/g, "") || "level"}.codmap`;
