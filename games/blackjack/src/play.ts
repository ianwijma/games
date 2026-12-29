/**
 * Shows an evening on one page. What moves, sounds and lies where is in `@games/cards`; here is what the
 * table of the site looks like, and what of an evening it has to know.
 */
import { createPlay as createTable, type Play as TablePlay } from "@games/cards";
import { copyOf } from "@games/react";
import type { Paint } from "@games/stage";
import { rulesOf, type View } from "./game";
import { bankPieces, scenery, siteLook } from "./look";

export type { Hud } from "@games/cards";

export interface Play extends Omit<TablePlay, "see" | "again"> {
  /** `restored`: it lay there already, so nothing moves. */
  see(view: View, restored?: boolean): void;
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
}

export function createPlay(
  canvas: HTMLCanvasElement,
  options: { cardBack: Paint; own: number; seats: readonly number[]; calm: boolean },
): Play {
  const { cardBack, own, seats, calm } = options;
  const table = createTable(canvas, {
    ...{ look: siteLook(cardBack), scenery, bank: bankPieces, seats, calm },
    own: own < 0 ? null : own,
  });
  return {
    ...{ watch: table.watch, resize: table.resize, label: table.label, sound: table.sound },
    ...{ press: table.press, drag: table.drag, release: table.release, dispose: table.dispose },
    get hud() {
      return table.hud;
    },
    see(view, restored) {
      const { tray, bank, stage } = view;
      const ends = stage !== "play";
      table.see({ table: view.table, rules: rulesOf(view), tray, bank, ends }, restored);
    },
    // What a graphics card drew is gone after the picture: so it is drawn again, and copied at once.
    picture: () => (table.again() ? copyOf(canvas) : null),
  };
}
