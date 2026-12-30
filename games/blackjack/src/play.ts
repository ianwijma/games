/**
 * Shows an evening on one page. What moves, sounds and lies where is in `@games/cards`; here is what the
 * table of the site looks like, and what of an evening it has to know.
 */
import {
  createPlay as createTable,
  roundPlaces,
  siteLook,
  type Play as TablePlay,
} from "@games/cards";
import { copyOf } from "@games/react";
import type { Paint } from "@games/stage";
import { LEAST } from "./dealers";
import { dealerOf, rulesOf, type View } from "./game";
import { officialBank, officialScenery, PRINTED, type Print } from "./official";

export type { Hud } from "@games/cards";

export interface Play extends Omit<TablePlay, "see" | "again" | "repaint"> {
  /** `restored`: it lay there already, so nothing moves. */
  see(view: View, restored?: boolean): void;
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
}

export interface PlayOptions {
  cardBack: Paint;
  own: number;
  seats: readonly number[];
  calm: boolean;
  /** The screen stands up, as a phone: then you see the middle of the table from close by. */
  tall: boolean;
  /** What it begins with. */
  view: View;
}

/** What is printed on the table with this dealer. */
const printOf = (view: View): Print => ({
  ...{ rules: rulesOf(view), least: LEAST, most: dealerOf(view).most[view.config.level] },
});

export function createPlay(canvas: HTMLCanvasElement, options: PlayOptions): Play {
  const { cardBack, own, seats, calm, tall, view: first } = options;
  let print = printOf(first);
  const table = createTable(canvas, {
    ...{ look: siteLook(cardBack), layout: roundPlaces(tall), seats, calm },
    ...{ scenery: officialScenery(tall, () => print), bank: officialBank(tall) },
    own: own < 0 ? null : own,
    // Under the cards of the dealer there are words on the cloth.
    beside: true,
  });
  return {
    ...{ watch: table.watch, resize: table.resize, label: table.label, sound: table.sound },
    ...{ press: table.press, drag: table.drag, release: table.release, dispose: table.dispose },
    get hud() {
      return table.hud;
    },
    see(view, restored) {
      const { tray, bank, stage } = view;
      const next = printOf(view);
      if (JSON.stringify(next) !== JSON.stringify(print)) {
        print = next;
        for (const sign of PRINTED) table.repaint(sign);
      }
      const ends = stage !== "play";
      table.see({ table: view.table, rules: next.rules, tray, bank, ends }, restored);
    },
    // What a graphics card drew is gone after the picture: so it is drawn again, and copied at once.
    picture: () => (table.again() ? copyOf(canvas) : null),
  };
}
