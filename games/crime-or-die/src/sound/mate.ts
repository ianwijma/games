/** What there is to hear of another player. */

/** Another player, as far as that can be heard. */
export interface Mate {
  id: string;
  x: number;
  y: number;
  shop: number;
  arm: number;
  blow: object | null;
  /** The number of the car they sit in, and whether they lean on its horn. */
  car: number;
  horn?: boolean;
}
