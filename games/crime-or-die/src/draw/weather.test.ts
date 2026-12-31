/**
 * The weather of the live page: the sky it begins under, what its player feels of it, and that it is that of the town. The scenes play
 * with test pages that have no sky, and `skyOf` in `scenes/kit.ts` does the same as what is here.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults, type Settings } from "../map/settings";
import type { City } from "../map/types";
import { PLAIN, testSpot } from "../play/testspot";
import { hourAt, weatherIn } from "../room/clock";
import { clearSky, gripOf, WEATHERS } from "../sky/weather";
import { Studio } from "./testview";
import { type Eye, Sky } from "./weather";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

describe("a player on the live page", () => {
  let studio: Studio;
  beforeAll(() => {
    studio = new Studio(makeCity({ ...defaults(), ...PLAIN }));
  });
  afterAll(() => studio.close());

  test("moves under a clear sky in the first picture, and then in the weather of the picture before", () => {
    const { view } = studio;
    const { x, y } = testSpot(view.city as City);
    const { me, town } = studio.play(x, y, { weather: "snow" });
    expect(view.sky.weather).toEqual(clearSky());
    /** Out on the sea it blows this much harder. With its gusts, so it is another wind in every picture. */
    const OPEN = 1.5;
    const felt: { grip: number; air: readonly number[]; wind: readonly number[] }[] = [];
    const step = me.step.bind(me);
    // Right when they move, so it also has to be in time.
    me.step = (wish) => {
      felt.push({ grip: town.grip, air: town.sea.air, wind: town.sea.wind });
      step(wish);
    };
    for (let n = 0; n < 4; n++) {
      const { swell, wind } = view.sky.weather;
      const [blows, grip] = [wind.map((v) => v * OPEN), gripOf(view.sky.weather)];
      const sky = { grip, air: swell ?? wind, wind: blows };
      felt.length = 0;
      studio.run(0.05);
      expect(felt.length, `picture ${n}`).toBeGreaterThan(0);
      for (const one of felt) expect(one, `picture ${n}`).toEqual(sky);
      expect(felt[0]?.grip, `picture ${n}`).toBeCloseTo(n === 0 ? 1 : 0.65, 5);
    }
  });
});

describe("the sky on the screen", () => {
  const ABOVE: Eye = { x: 0, y: 0, height: 45, wide: 1.6, up: 60 };
  const HOURS = [3, 14, 21];
  const MOMENTS = [0, 31.4, 170, 512.5, 1333, 4000];
  /** What it makes of a moment, for a page that sets its clock and its weather as `room/page.ts` does. */
  function seen(settings: Settings, moment: number, sky: string | null, later: number) {
    const own = new Sky();
    const look = {
      ...{ ...settings, "day-length": 0, "time-of-day": hourAt(settings, moment, later) },
      ...(sky !== null && { weather: sky }),
    };
    own.move(look, moment, ABOVE, null, false);
    return own.weather;
  }

  test.each([...Object.keys(WEATHERS), "changing"])("%s: is that of the town", (weather) => {
    for (const strength of [100, 40]) {
      for (const hour of HOURS) {
        const settings = {
          ...{ ...defaults(), seed: "h", weather, "weather-strength": strength },
          ...{ "time-of-day": hour, "day-length": 20 },
        };
        for (const moment of MOMENTS) {
          const about = `${strength}%, begins at ${hour}, after ${moment} s`;
          expect(seen(settings, moment, null, 0), about).toEqual(weatherIn(settings, moment));
        }
      }
    }
  });

  test("also after a cheat changed the weather and the clock", () => {
    const settings = { ...defaults(), seed: "h", weather: "changing", "day-length": 20 };
    for (const moment of MOMENTS) {
      expect(seen(settings, moment, "storm", 7)).toEqual(weatherIn(settings, moment, "storm", 7));
    }
  });
});
