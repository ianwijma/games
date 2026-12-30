/**
 * A kind of machine: its rules as data, and what makes it look like itself. The game on the site has one,
 * `machines/fruit-kind.ts`. Another kind is another file, and nothing else changes.
 */
import type { Colour, Machine, Material, Sign, Skin, StageLook } from "@games/wheels/slots";
import { createContext, useContext } from "react";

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

/** The kind that this page is about. */
export const KindContext = createContext<Kind | null>(null);
export function useKind(): Kind {
  const kind = useContext(KindContext);
  if (!kind) throw new Error("There is no machine around this");
  return kind;
}

const SIZE = 96;
const made = new WeakMap<Kind, Map<Sign, string>>();
/** A sign for `src` of an image. Painted once, and only in a browser. */
export function pictureOf(kind: Kind, sign: Sign): string {
  const all = made.get(kind) ?? new Map<Sign, string>();
  made.set(kind, all);
  const known = all.get(sign);
  if (known) return known;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [SIZE, SIZE];
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.scale(SIZE * 0.96, SIZE * 0.96);
  kind.paint(ctx, sign);
  const url = canvas.toDataURL();
  all.set(sign, url);
  return url;
}
