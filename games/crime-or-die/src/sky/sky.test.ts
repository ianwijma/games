import { describe, expect, test } from "vitest";
import { clockText, lightAt } from "./day";
import { blend, flashAt, fogOf, gripOf, WEATHERS, weatherAt } from "./weather";

describe("the day", () => {
  test("the light never jumps, not at midnight either", () => {
    const step = 1 / 120;
    let last = lightAt(0);
    for (let h = step; h <= 24; h += step) {
      const now = lightAt(h);
      for (let k = 0; k < 3; k++) {
        const jump = Math.abs((now.light[k] as number) - (last.light[k] as number));
        expect(jump, `light at ${clockText(h)}`).toBeLessThan(0.012);
        const shade = Math.abs((now.shadow[k] as number) - (last.shadow[k] as number));
        expect(shade, `shadow at ${clockText(h)}`).toBeLessThan(0.012);
      }
      expect(Math.abs(now.lamps - last.lamps)).toBeLessThan(0.012);
      last = now;
    }
  });

  test("sunset is orange, then pink and violet, and never grey", () => {
    const { light: noon } = lightAt(12.75);
    const { light: orange } = lightAt(18.5);
    expect(orange[0] / orange[2]).toBeGreaterThan(1.7);
    expect(noon[0] / noon[2]).toBeLessThan(1.15);
    for (let h = 18; h < 22; h += 0.05) {
      const { light } = lightAt(h);
      const [most, least] = [Math.max(...light), Math.min(...light)];
      expect((most - least) / most, clockText(h)).toBeGreaterThan(0.17);
    }
    // Less than half as bright at night, but never black.
    const bright = (h: number) => lightAt(h).light.reduce((a, b) => a + b, 0) / 3;
    expect(bright(2) / bright(13)).toBeGreaterThan(0.4);
    expect(bright(2) / bright(13)).toBeLessThan(0.6);
  });

  test("shadows go from left to right and never get endless", () => {
    expect(lightAt(8).sun[0]).toBeLessThan(-0.5);
    expect(Math.abs(lightAt(12.75).sun[0])).toBeLessThan(0.05);
    expect(lightAt(17).sun[0]).toBeGreaterThan(0.5);
    for (let h = 0; h < 24; h += 0.1) {
      const { sun, cap } = lightAt(h);
      expect(sun[1]).toBeGreaterThan(0.2);
      const tower = ((cap * 100) / (cap + 100)) * Math.hypot(...sun);
      expect(tower, clockText(h)).toBeLessThan(36);
    }
  });

  test("clouds take the colour and the shadows away", () => {
    const [clear, grey] = [lightAt(18.5), lightAt(18.5, 0.9)];
    expect(grey.light[0] / grey.light[2]).toBeLessThan(clear.light[0] / clear.light[2] - 0.4);
    const dark = (l: typeof clear) => l.shadow[1] / l.light[1];
    expect(dark(grey)).toBeGreaterThan(dark(clear) + 0.1);
    expect(clockText(19.5)).toBe("19:30");
  });
});

describe("the weather", () => {
  test("the same seed and clock give the same weather, and it changes softly", () => {
    const seen = new Set<string>();
    let last = weatherAt("changing", 5, 0);
    for (let s = 0; s < 6000; s++) {
      const now = weatherAt("changing", 5, s);
      expect(now).toEqual(weatherAt("changing", 5, s));
      expect(Math.abs(now.rain - last.rain)).toBeLessThan(0.06);
      expect(Math.abs(now.fog - last.fog)).toBeLessThan(0.06);
      expect(Math.abs(now.wet - last.wet)).toBeLessThan(0.09);
      seen.add(
        now.rain > 0.5 ? "rain" : now.fog > 0.5 ? "fog" : now.clouds > 0.5 ? "cloudy" : "clear",
      );
      last = now;
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  test("grip gets less in the rain and in the snow, but you can still drive", () => {
    expect(gripOf(WEATHERS.clear)).toBe(1);
    expect(gripOf(WEATHERS.storm)).toBeCloseTo(0.85, 2);
    expect(gripOf(WEATHERS.snow)).toBeCloseTo(0.65, 2);
    expect(weatherAt("storm", 1, 0, 0).rain).toBe(0);
  });

  test("in the thickest fog you still see around you, and further at speed", () => {
    expect(fogOf(0).most).toBe(0);
    const [still, fast] = [fogOf(1), fogOf(1, 25)];
    expect(still.from).toBeGreaterThan(11);
    expect(still.most).toBeLessThan(0.9);
    expect(fast.to).toBeGreaterThan(50);
    expect(fogOf(0.34).most).toBeLessThan(0.3);
  });

  test("lightning: one flash at a time, never two within eight seconds", () => {
    let last = -99;
    let was = 0;
    let count = 0;
    for (let s = 0; s < 600; s += 0.02) {
      const now = flashAt(WEATHERS.storm, 3, s);
      if (now > 0 && was === 0) {
        expect(s - last).toBeGreaterThan(8);
        last = s;
        count++;
      }
      was = now;
    }
    expect(count).toBeGreaterThan(20);
    expect(flashAt(WEATHERS.rain, 3, 100)).toBe(0);
    expect(blend(WEATHERS.clear, WEATHERS.rain, 0.5).rain).toBeGreaterThan(0.2);
  });
});
