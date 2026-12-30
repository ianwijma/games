/**
 * The face of a card that is made to be bent open: pips, and no number in the corners, or one corner would tell it all.
 * Of a card that nobody knows yet it paints only what is sure. In centimetres, with 0, 0 in the middle.
 */
import type { Paint } from "@games/stage";
import { RANKS, rankOf, SUITS, suitOf } from "../cards";
import { drawSuit } from "../draw/faces";
import { DISPLAY } from "../draw/site";
import { hasLine, LONG, PIP, surePips, WIDE } from "./bend";
import { kindOf, type May } from "./count";

const INK = { black: "#241d19", red: "#c8322b" } as const;

/** What is known of a card. */
export interface Known {
  may: May;
  /** Its place in `SUITS`. */
  suit: number;
  /** The card itself. Null: nobody may know it yet. */
  card: number | null;
}

export const bentFace =
  ({ may, suit, card }: Known): Paint =>
  (ctx) => {
    const sure = card === null ? may : [kindOf(card)];
    const name = SUITS[card === null ? suit : suitOf(card)] ?? "spades";
    ctx.fillStyle = name === "hearts" || name === "diamonds" ? INK.red : INK.black;
    if (hasLine(sure) === true) {
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 0.1;
      ctx.beginPath();
      ctx.roundRect(-WIDE / 2 + 0.55, -LONG / 2 + 0.55, WIDE - 1.1, LONG - 1.1, 0.2);
      ctx.stroke();
      ctx.globalAlpha = 0.1;
      ctx.fill();
      ctx.globalAlpha = 1;
      for (const turn of [0, Math.PI]) {
        ctx.save();
        ctx.rotate(turn);
        drawSuit(ctx, name, 1.75, -2.95, 1.1);
        drawSuit(ctx, name, -1.75, -2.95, 1.1);
        if (card !== null) {
          ctx.font = `900 2.9px ${DISPLAY}`;
          ctx.textAlign = "center";
          ctx.fillText(RANKS[rankOf(card)] ?? "", 0, -0.7);
        }
        ctx.restore();
      }
      return;
    }
    const pips = surePips(sure);
    for (const [x, y] of pips) {
      ctx.save();
      ctx.translate(x, y);
      // As on a real card the lower half stands on its head.
      if (y > 0) ctx.rotate(Math.PI);
      drawSuit(ctx, name, 0, 0, card !== null && pips.length === 1 ? 3 : PIP * 2);
      ctx.restore();
    }
  };
