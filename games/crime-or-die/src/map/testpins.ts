/**
 * For tests: bytes and lists as they were on the day somebody stored them, in a `.json` file next to the test. Devices of
 * another version, saves and links count on them, so a test that goes red here means: this change breaks those.
 *
 * Only when that is what you want, store them again, and read the difference before you commit it:
 * `PINS=write npx vitest run <the test>` in `games/crime-or-die`, and then `npx biome format --write <the file>`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { env } from "node:process";
import { expect } from "vitest";

/** On CI nothing is ever stored, or a pin would always fit. */
export const WRITES = env.PINS === "write" && !env.CI;

/** So many letters of a message on one line, so a difference shows where it is. 76 of them are 57 bytes. */
const WIDE = 76;
export const inLines = (text: string): string[] =>
  text.match(new RegExp(`.{1,${WIDE}}`, "g")) ?? [];

/** What comes out of something that goes as JSON. In there everything has a name, so the order does not matter. */
export const asSent = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

/** The pins in one file, such as `new URL("./packets.json", import.meta.url)`. */
export function pinsIn(file: URL) {
  const read = (): Record<string, unknown> => {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      if (WRITES) return {};
      throw error;
    }
  };
  /** Whether this is still what was stored under that name. */
  return (name: string, now: unknown) => {
    const all = read();
    if (WRITES) {
      writeFileSync(file, `${JSON.stringify({ ...all, [name]: now }, null, 2)}\n`);
      return;
    }
    expect(Object.keys(all), "stored pins").toContain(name);
    expect(now, name).toStrictEqual(all[name]);
  };
}
