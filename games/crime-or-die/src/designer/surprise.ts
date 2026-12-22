/** Random settings, for "Surprise me" and "New seed". */
import { MAP_SETTINGS, type Settings } from "../map/index";

const WORDS =
  "dusk neon brick harbour copper velvet static thunder paper cobalt cherry gravel lantern magnet pepper rocket saddle tunnel".split(
    " ",
  );

export function newSeed(random = Math.random): string {
  return `${WORDS[Math.floor(random() * WORDS.length)]}-${Math.floor(random() * 9000) + 1000}`;
}

/** Everything that is not locked, somewhere on its slider. Most stay near their normal value. */
export function surprise(now: Settings, locks: Set<string>, random = Math.random): Settings {
  const out: Settings = { ...now, seed: newSeed(random) };
  for (const s of MAP_SETTINGS) {
    if (locks.has(s.name) || s.name.startsWith("reroll-")) continue;
    if (s.kind === "choice") {
      out[s.name] =
        (s.options[Math.floor(random() * s.options.length)] ?? s.options[0])?.value ?? s.value;
    } else if (s.kind === "number") {
      const pull = random() * random();
      const v =
        random() < 0.5 ? s.value - (s.value - s.low) * pull : s.value + (s.high - s.value) * pull;
      out[s.name] = Number((Math.round(v / s.step) * s.step).toFixed(4));
    }
  }
  return out;
}
