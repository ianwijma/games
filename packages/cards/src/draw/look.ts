import type { Colour, Paint, StageLook } from "@games/stage";

/** How a table with cards looks in a game: the light and the camera of the stage, and the pieces. */
export interface TableLook extends StageLook {
  /** The face of a card, from 0 to 51. Paints in millimetres, 63 by 88, with 0, 0 in the middle. */
  face(card: number): Paint;
  back: Paint;
  /** The colour of the paper: its side, and what the paintings leave empty. */
  paper: Colour;
  /** What each chip looks like, by what it is worth. Paints in a circle with radius 1. */
  chips: Readonly<Record<number, Paint>>;
  /** The brass of the cups that hide a choice. Default: that of the site. */
  cup?: { colour: Colour; dark: Colour };
  /** Dots over the width of a card. Default 288: sharp when it is a third of a phone wide. */
  dots?: number;
}
