/** Somebody upright: standing, walking, running, at work or with a weapon. */
import { type ArmId, armOf } from "../../people/arms";
import type { Item, Look } from "../../people/look";
import type { Tool } from "../../people/temper";
import { GUNS } from "../arms";
import type { Colour, Solids } from "../solids";
import { batter, boxer, gunner } from "./armed";
import { tank } from "./boiler";
import { item } from "./carried";
import { head } from "./head";
import { BLACK, dark, WHITE } from "./parts";
import type { Pose } from "./pose";

/** Who does not play has one of our guns, or something else to hit with. */
const NAMES: ReadonlySet<string> = new Set(GUNS.values());
const isGun = (tool: Tool): tool is Tool & ArmId => NAMES.has(tool);

/** What the arms of somebody at work do. */
function workingArms(
  o: Solids,
  l: Look,
  state: "busy" | "cross" | "cuffs" | "relief",
  clock: number,
) {
  const w = 0.5 * l.size;
  const [skin, sleeve] = [l.skin as Colour, dark(l.top, 0.9)];
  const t = clock * 5 + l.dice * 9;
  /** Where a hand is, for the one side or the other. */
  const hands: Record<typeof state, (side: number) => [number, number, number]> = {
    busy: (side) => [
      0.44 + Math.sin(t + side) * 0.05,
      side * 0.17 + Math.cos(t * 0.7) * 0.05,
      1.02,
    ],
    cross: (side) => [0.24, -side * 0.2, 1.12 + side * 0.05],
    cuffs: (side) => [-0.27, side * 0.07, 0.9],
    relief: (side) => [0.2, side * 0.07, 0.84],
  };
  for (const side of [1, -1]) {
    const shoulder: [number, number, number] = [0, side * w * 0.95, 1.26];
    const hand = hands[state](side);
    o.beam(shoulder, hand, 0.16, sleeve);
    const [a, b, z] = hand;
    o.box([a - 0.08, a + 0.08], [b - 0.08, b + 0.08], [z - 0.06, z + 0.09], skin);
  }
  if (state === "cuffs") o.box([-0.33, -0.23], [-0.13, 0.13], [0.96, 1.02], [222, 228, 240]);
}

/** Somebody upright, on the spot where `o` was put and looking along its direction. */
export function figure(
  o: Solids,
  l: Look,
  p: Pick<
    Pose,
    "steps" | "pace" | "state" | "clock" | "plain" | "arm" | "blow" | "flinch" | "tool"
  >,
) {
  const { size } = l;
  /** How far back a blow throws them: the shoulders a bit, and the head twice as far. */
  const back = (p.flinch ?? 0) * 0.17;
  const panic = p.state === "panic";
  const swing = p.pace > 0.1 ? Math.sin(p.steps * (p.state === "run" || panic ? 2.6 : 3.6)) : 0;
  const run = p.state === "run" || panic || l.kind.runs === true;
  const [top, legs] = [l.top as Colour, l.legs as Colour];
  const w = 0.5 * size;
  const shoes: Colour = l.kind.name === "nurse" ? WHITE : BLACK;
  const riding = l.item === "wheelchair" || l.item === "board";
  if (!p.plain) {
    const reach = (run ? 0.42 : 0.28) * swing;
    if (riding) o.box([-0.1, 0.4], [-0.2, 0.2], [0.35, 0.6], legs);
    else {
      o.box([-0.12 + reach, 0.2 + reach], [0.06, 0.26], [0, 0.8], legs);
      o.box([-0.12 - reach, 0.2 - reach], [-0.26, -0.06], [0, 0.8], legs);
      o.box([0.1 + reach, 0.3 + reach], [0.06, 0.26], [0, 0.14], shoes);
      o.box([0.1 - reach, 0.3 - reach], [-0.26, -0.06], [0, 0.14], shoes);
    }
  }
  // Shoulders, and arms that swing against the legs.
  o.box([-0.19 - back, 0.19 - back], [-w, w], [0.8, 1.42], top);
  if (l.head === "boiler") tank(o, w, back, l.thing as Colour);
  const { tool } = p;
  const mine = p.arm === undefined ? undefined : GUNS.get(p.arm);
  const gun = tool && isGun(tool) ? tool : mine;
  const swings = tool === "bat" || (p.arm !== undefined && armOf(p.arm).swings);
  if (tool === "cane") {
    // Round and round with it, at whatever is there.
    const turn = Math.sin(p.clock * 11) * 1.5;
    const hand: [number, number, number] = [0.42, w * 0.3, 1.2];
    for (const s of [1, -1]) o.beam([0, s * w * 0.95, 1.24], hand, 0.17, dark(l.top, 0.9));
    const end = [0.42 + Math.cos(turn) * 1.25, w * 0.3 + Math.sin(turn) * 1.25, 1.05] as const;
    o.beam(hand, [end[0], end[1], end[2]], 0.06, WHITE as Colour);
  } else if (back > 0.02 && !p.arm && !p.blow) {
    // Both hands up before the face.
    for (const s of [1, -1]) {
      o.beam([-back, s * w * 0.95, 1.24], [0.26 - back, s * 0.16, 1.46], 0.17, dark(l.top, 0.9));
      const at = 0.28 - back;
      o.box(
        [at - 0.08, at + 0.09],
        [s * 0.15 - 0.09, s * 0.15 + 0.09],
        [1.4, 1.6],
        l.skin as Colour,
      );
    }
  } else if (gun) gunner(o, l, gun, p.blow ?? null);
  else if (swings) batter(o, l, p.blow ?? null, swing);
  else if (p.blow || tool) {
    // Without a blow they hold up their fists.
    const blow = p.blow ?? { part: 1, side: 1 as const };
    // A knife is always in the same hand.
    boxer(o, l, tool === "knife" ? { ...blow, side: 1 } : blow, tool === "knife");
  } else if (
    p.state === "busy" ||
    p.state === "cross" ||
    p.state === "cuffs" ||
    p.state === "relief"
  ) {
    workingArms(o, l, p.state, p.clock);
  } else if (!p.plain) {
    const arm = p.state === "hands" ? null : swing * (run ? 0.3 : 0.17);
    for (const side of [1, -1]) {
      const [b0, b1] = side > 0 ? [w - 0.02, w + 0.13] : [-w - 0.13, -w + 0.02];
      if (p.state === "surrender" || panic) {
        // Wide, or from above you would only see two dots. Who runs waves them, each in its own time.
        const wave = panic ? Math.sin(p.clock * 11 + side * 1.4 + l.dice * 9) : 0;
        const high = 1.82 + (panic ? wave * 0.14 : Math.sin(p.clock * 9 + side) * 0.05);
        const [on, out] = [0.14 + wave * 0.2, side * (w + 0.34 - wave * 0.1)];
        o.beam([0.02, side * w, 1.3], [on, out, high], 0.15, top);
        const hand = [out - 0.09, out + 0.09] as [number, number];
        o.box([on - 0.08, on + 0.1], hand, [high, high + 0.16], l.skin as Colour);
        continue;
      }
      if (arm === null) {
        o.box([0.05, 0.22], [b0, b1], [1.3, 2], top);
        o.box([0.03, 0.24], [b0, b1], [2, 2.15], l.skin as Colour);
        continue;
      }
      const holds = (l.item === "phone" || p.state === "phone") && side > 0;
      const a = holds ? 0.24 : -arm * side;
      o.box([a - 0.13, a + 0.15], [b0, b1], [0.85, 1.36], dark(l.top, 0.9));
      o.box(
        [a + (holds ? 0.1 : -0.05), a + (holds ? 0.28 : 0.13)],
        [b0, b1],
        [holds ? 1.1 : 0.74, holds ? 1.25 : 0.88],
        l.skin as Colour,
      );
    }
  }
  head(o, l, 0.02 - back * 2, p);
  // Whoever fights drops what they carry, and so does who runs with both hands in the air.
  if (!p.plain && !tool && !(panic && DROPS.has(l.item))) item(o, l, p, swing);
}
/** What somebody lets go of when they run for their life. */
const DROPS: ReadonlySet<Item> = new Set([
  ...(["case", "phone", "bags", "cup", "foodbag", "map", "towel", "icecream", "camera"] as const),
]);
const WORN: ReadonlySet<Item> = new Set(["none", "backpack", "skates"]);
/** How somebody runs away: most of them wave their arms, but nobody does with a pram or a dog. */
export const fleeOf = ({ item: carries, dice }: Look): "panic" | "run" =>
  dice < 0.75 && (DROPS.has(carries) || WORN.has(carries)) ? "panic" : "run";
