/**
 * How good the picture is (feedback 276). Whoever has a computer picks it, a phone always has the usual one. It only changes the
 * picture: the city, and everybody in it, stay the same.
 *
 * What moves has all its parts in every one of them. Without those it saves less than half a millisecond per picture, and there
 * are no headlights and sirens any more.
 */
export interface Detail {
  /** How big a pixel of the picture is, in times the usual size. It is what a slow graphics card feels most. */
  pixel: number;
  /** Parked cars and moored boats have all their parts, like those that drive. Half as many boxes again in the streets. */
  parked: boolean;
  /** Metres past the edge of the screen that are made already, so nothing grows there while somebody looks. */
  ahead: number;
}
/** From the least work for a computer to the most. */
export const DETAILS: readonly Detail[] = [
  { pixel: 1.5, parked: false, ahead: 20 },
  { pixel: 1, parked: false, ahead: 20 },
  { pixel: 1, parked: true, ahead: 90 },
  { pixel: 0.5, parked: true, ahead: 90 },
];
/** Which of those it is for whoever never picked one. */
export const USUAL_DETAIL = 1;
export const detailOf = (n: number): Detail => DETAILS[n] ?? (DETAILS[USUAL_DETAIL] as Detail);
