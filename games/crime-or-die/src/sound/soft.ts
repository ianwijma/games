/**
 * What goes on for long, made without hiss (feedback 263 and 265). Noise that never changes is static to anybody, whatever it is
 * supposed to be. So rain is many drops, water is many bubbles, and wind is a howl that goes up and down.
 */
import { Dice, type Hiss, Tape } from "./dsp";

/** Drops on a street: a few close by, and many further off. `each`: how many in a second. */
export function drops(seconds: number, each: number, seed: number): Tape {
  const [tape, dice] = [new Tape(seconds, seed), new Dice(seed * 3 + 1)];
  for (let n = 0; n < seconds * each; n++) {
    const at = dice.of(0, seconds - 0.06);
    const near = dice.next() ** 3;
    // Every drop is a small bubble, and that sings a little higher until it is gone.
    const from = 620 * 6 ** dice.next();
    const own = { at, lasts: dice.of(0.012, 0.03) + near * 0.02, loud: 0.05 + near * 0.8 };
    tape.tone({ ...own, from, to: from * dice.of(1.1, 1.5), attack: 0.0012, falls: 6 });
    if (n % 3 > 0) continue;
    const splat = { at, lasts: 0.006 + near * 0.006, loud: 0.05 + near * 0.4, attack: 0.0006 };
    tape.hiss({ ...splat, pass: "band", from: dice.of(900, 2600), q: 2.5, falls: 6 });
  }
  return tape.through("low", 4200);
}
/** The same on the roof of a car, for who sits below it: lower, and the sheet rings along. */
export function drumming(seconds: number, each: number, seed: number): Tape {
  const [tape, dice] = [new Tape(seconds, seed), new Dice(seed * 3 + 1)];
  for (let n = 0; n < seconds * each; n++) {
    const near = dice.next() ** 2.4;
    const from = dice.of(230, 540);
    const own = { at: dice.of(0, seconds - 0.1), lasts: 0.03 + near * 0.045, attack: 0.0012 };
    const loud = 0.08 + near * 0.8;
    tape.tone({ ...own, loud, from: from * 1.25, to: from, bends: 3, falls: 6 });
    tape.tone({ ...own, loud: loud * 0.3, from: from * 2.7, falls: 7 });
  }
  return tape.through("low", 2200);
}
/** Water that laps and gurgles: bubbles between these two hertz, more of them where `much` is higher. */
export function bubbles(
  seconds: number,
  each: number,
  seed: number,
  [low, high]: readonly [number, number],
  much: (part: number) => number = () => 1,
): Tape {
  const [tape, dice] = [new Tape(seconds, seed), new Dice(seed * 5 + 3)];
  for (let n = 0; n < seconds * each; n++) {
    const at = dice.of(0, seconds - 0.14);
    if (dice.next() > much(at / seconds)) continue;
    const from = low * (high / low) ** dice.next();
    const own = { at, lasts: dice.of(0.035, 0.12), loud: 0.1 + 0.7 * dice.next() ** 2 };
    tape.tone({ ...own, from, to: from * dice.of(1.15, 1.7), attack: 0.008, falls: 3 });
  }
  return tape;
}
/** Wind round the corner of a house: every gust is one note that slides, and the next one begins before it is over. */
export function howl(seconds: number, gusts: number, seed: number): Tape {
  const [tape, dice] = [new Tape(seconds, seed), new Dice(seed)];
  for (let n = 0; n < gusts; n++) {
    const lasts = dice.of(3.2, 5);
    const from = dice.of(210, 430);
    const gust = new Tape(lasts, seed + n * 31 + 1).hiss({
      ...{ lasts, loud: dice.of(0.45, 1), pass: "band", q: 16, attack: lasts * 0.42, falls: 1.6 },
      ...{ from: from * dice.of(0.75, 0.95), to: from * dice.of(1.05, 1.35) },
    });
    tape.lay(gust, 1, (n / gusts) * seconds + dice.of(0, 0.6), true);
  }
  return tape;
}
/** So deep that nobody hears a hiss in it: only for what is below 300 hertz. `more`: how much longer than the loop it is. */
export function deep(seconds: number, seed: number, more: number, ...all: Omit<Hiss, "lasts">[]) {
  const lasts = seconds * more;
  const tape = new Tape(lasts, seed);
  for (const h of all) tape.hiss({ attack: 0.0001, hold: 999, ...h, lasts });
  return tape;
}
/** Notes that go on for ever. They go a whole number of times into the loop, so it has no seam. */
export function hum(seconds: number, notes: readonly (readonly [hertz: number, loud: number])[]) {
  const tape = new Tape(seconds);
  for (const [hertz, loud] of notes) {
    const from = Math.round(hertz * seconds) / seconds;
    tape.tone({ lasts: seconds, loud, from, attack: 0, hold: 999 });
  }
  return tape;
}
