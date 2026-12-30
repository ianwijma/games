/** The ground under a car or under somebody on foot. */

/** How high the ground is, counted from the street, and how much it rises per metre each way. */
export interface Surface {
  z: number;
  gx: number;
  gy: number;
}
