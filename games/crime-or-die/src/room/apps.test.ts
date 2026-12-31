/** The three lists of apps, that make one phone together. What is on it and when: `board.test.tsx`. */
import { expect, test } from "vitest";
import type { AppPart } from "../designer/apppart";
import { CHEAT_APPS, OWN_APPS } from "../designer/ownapps";
import { ROOM_APPS } from "./apps";

type AnyApp = Pick<AppPart<never>, "id" | "under">;
const PHONE: readonly AnyApp[] = [...OWN_APPS, ...ROOM_APPS, ...CHEAT_APPS];
/** Every app that somebody wrote, by its name. One file can give a few of them in a row, such as the screens behind the settings. */
const files: Readonly<Record<string, object>> = import.meta.glob(
  ["./apps/*.tsx", "../designer/apps/*.tsx", "../features/*/app.tsx"],
  { eager: true },
) as never;
const WRITTEN = Object.values(files)
  .flatMap((all) => Object.values(all).flat())
  .filter((one): one is AnyApp => typeof one === "object" && one !== null && "Screen" in one);
const ids = (apps: readonly AnyApp[]) => apps.map((a) => a.id).sort();

test("every app that somebody wrote is on the phone, and once", () => {
  expect(ids(PHONE)).toEqual(ids(WRITTEN));
  expect(new Set(PHONE).size).toBe(PHONE.length);
});
test("no two have the same name", () => {
  expect(new Set(ids(PHONE)).size).toBe(PHONE.length);
});
test("a screen of another app has that one to go back to, and that one has a tile", () => {
  const tiles = PHONE.filter((a) => a.under === undefined).map((a) => a.id);
  const behind = PHONE.flatMap((a) => a.under ?? []);
  expect(behind.length).toBeGreaterThan(0);
  expect(behind.filter((id) => !tiles.includes(id))).toEqual([]);
});
