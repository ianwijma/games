/** What somebody looks at until their city is whole: all of it that came in, from above. */
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { Card, canvasOn, plainCanvas } from "../draw/testcard";
import { generate } from "../map/generate";
import { defaults } from "../map/settings";
import { PLAIN } from "../play/testspot";
import { RoomPage } from "./page";

vi.setConfig({ testTimeout: 60_000 });
beforeAll(() => {
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  vi.stubGlobal("document", { createElement: plainCanvas });
});
afterAll(() => void vi.unstubAllGlobals());

test("nothing before its coasts are there, then each part as it comes, and nothing more once it is whole", () => {
  const page = new RoomPage(canvasOn(new Card(), 640, 360));
  const { view } = page;
  const draws = vi.spyOn(view, "draw");
  let now = 1000;
  /** Whether there is a picture, and what is in it. */
  const looks = () => {
    draws.mockClear();
    now += 16;
    page.overlook(now);
    return draws.mock.calls.length === 0 ? null : view.stats.calls;
  };
  expect(looks()).toBeNull();

  const settings = { ...defaults(), ...PLAIN, "island-count": 2, "hub-size": 2, seed: "h" };
  const pictures: (number | null)[] = [];
  for (const step of generate(settings, { rough: true })) {
    if (step.type === "done") break;
    page.add(step, undefined, () => {});
    pictures.push(looks());
    if (step.type !== "coast") continue;
    // All of it is on the screen, as far as it is there.
    const { x0, y0, x1, y1 } = view.bounds;
    expect(view.camera).toMatchObject({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
    expect(view.camera.height).toBeGreaterThan(y1 - y0);
  }
  expect(pictures.every((calls) => calls !== null && calls > 0)).toBe(true);
  // The streets and houses come over the coasts.
  expect(pictures.at(-1)).toBeGreaterThan(pictures[0] as number);
  // Whole: from here on this page has its time for the first picture in the street.
  Object.assign(view, { city: {} });
  expect(looks()).toBeNull();
});
