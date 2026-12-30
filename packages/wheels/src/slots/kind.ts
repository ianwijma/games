/**
 * A kind of machine: its rules as data, and what makes it look like itself. The four that there are live in
 * `machines/`. Another kind is another file, and nothing else changes.
 */
import type { Colour, Material, StageLook } from "@games/stage";
import type { Skin } from "../draw/shape";
import type { Machine, Sign } from "./card/machine";

export interface Style {
  body: Material;
  posts: Material;
  metal: Material;
  tray: Material;
  dark: Material;
  glass: Material;
  /** The lamps, when they are on and off. */
  lamps: readonly [on: Colour, off: Colour];
  /** What the name is printed with on its metal plate. */
  ink: Colour;
  paper: Colour;
  /** The light behind the paper, and the edge of a drum that is held. */
  behind: Colour;
  held: Colour;
  lever: { rod: Skin; ball: Skin };
  coin: Skin;
  room: Colour;
  light: StageLook["light"];
  /** Colours of the page around it, when it has others than the site: `--felt` and so on, from `table.css`. */
  page?: Readonly<Record<`--${string}`, string>>;
}

export interface Kind {
  /** Also the name of what is kept in the browser: never change it. */
  id: string;
  title: string;
  machine: Machine;
  /** Paints a sign with its middle at 0, 0, about 1 wide and 1 high. */
  paint(ctx: CanvasRenderingContext2D, sign: Sign): void;
  style: Style;
}

const DOTS = 96;
const made = new WeakMap<Kind, Map<string, string>>();
/** A sign for `src` of an image, so many dots wide. Painted once, and only in a browser. */
export function pictureOf(kind: Kind, sign: Sign, dots = DOTS): string {
  const all = made.get(kind) ?? new Map<string, string>();
  made.set(kind, all);
  const key = `${sign} ${dots}`;
  const known = all.get(key);
  if (known) return known;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [dots, dots];
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.translate(dots / 2, dots / 2);
  ctx.scale(dots * 0.96, dots * 0.96);
  kind.paint(ctx, sign);
  const url = canvas.toDataURL();
  all.set(key, url);
  return url;
}
