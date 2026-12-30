/** What a seed looks like that nobody typed: a word and a number. */
const WORDS =
  "dusk neon brick harbour copper velvet static thunder paper cobalt cherry gravel lantern magnet pepper rocket saddle tunnel".split(
    " ",
  );

/** Whoever asks brings the chance: the host has its own dice, and only a screen may take `Math.random`. */
export function seedFrom(random: () => number): string {
  return `${WORDS[Math.floor(random() * WORDS.length)]}-${Math.floor(random() * 9000) + 1000}`;
}
