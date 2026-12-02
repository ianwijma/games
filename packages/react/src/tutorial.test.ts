import { expect, test } from "vitest";
import { createTutorialStore, tutorialKey, tutorialOpen } from "./tutorial";

const memory = () => {
  const backing = new Map<string, string>();
  const area = () => ({
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => void backing.set(key, value),
  });
  return { backing, area };
};

test("unseen until marked, then saved under the game's key", () => {
  const { backing, area } = memory();
  const store = createTutorialStore("boxed-in", area);
  expect(store.seen()).toBe(false);
  let calls = 0;
  store.subscribe(() => calls++);
  store.markSeen();
  expect(calls).toBe(1);
  expect(store.seen()).toBe(true);
  expect(backing.get("games:tutorial:boxed-in")).toBe("done");
  expect(tutorialKey("x")).toBe("games:tutorial:x");
  // A fresh page reads it; another game is unaffected.
  expect(createTutorialStore("boxed-in", area).seen()).toBe(true);
  expect(createTutorialStore("other", area).seen()).toBe(false);
});

test("blocked or missing storage counts as seen and never throws", () => {
  const blocked = createTutorialStore("g", () => {
    throw new Error("blocked");
  });
  expect(blocked.seen()).toBe(true);
  expect(() => blocked.markSeen()).not.toThrow();
  const broken = createTutorialStore("g", () => ({
    getItem: () => {
      throw new Error("no");
    },
    setItem: () => {
      throw new Error("no");
    },
  }));
  expect(broken.seen()).toBe(true);
  expect(() => broken.markSeen()).not.toThrow();
  expect(createTutorialStore("g", () => undefined).seen()).toBe(true);
});

test("the tutorial opens when asked or first due, only in the lobby, only if the game has one", () => {
  const base = { hasTutorial: true, inLobby: true, seen: true, asked: false };
  expect(tutorialOpen(base)).toBe(false);
  expect(tutorialOpen({ ...base, seen: false })).toBe(true);
  expect(tutorialOpen({ ...base, asked: true })).toBe(true);
  expect(tutorialOpen({ ...base, seen: false, inLobby: false })).toBe(false);
  expect(tutorialOpen({ ...base, asked: true, inLobby: false })).toBe(false);
  expect(tutorialOpen({ ...base, seen: false, hasTutorial: false })).toBe(false);
});
