/**
 * From where a list counts. A place in the game is one place in the whole world, in numbers of 64 bits. But what a land stores, and what
 * goes to the graphics card, has 32 bits: steps of 1 mm at 15 km from where it counts, and of 3 cm at 300 km. Then things shake. So such a
 * list counts from a middle close to what is in it, and whoever reads it knows which one.
 *
 * The city counts from `HOME`. So for the city nothing is taken off, and all its numbers are what they always were.
 */
export interface Middle {
  readonly x: number;
  readonly y: number;
}

/**
 * Every middle lies on whole steps of so many metres. All patterns of the sea fit in it: 1.6, 2, 7, 12, 40 and 60 metres and so on. So the
 * sea looks the same whoever counts, and nobody sees where one middle ends and the next one begins. See `steps` in `draw/skyshaders.ts`.
 */
export const GRAIN = 840;

/** The middle of the city. */
export const HOME: Middle = { x: 0, y: 0 };

// `+ 0`: never -0.
const near = (v: number, apart: number) => Math.round(v / apart) * apart + 0;
/** The middle that is the closest to a place: for the lists of a piece of land. */
export const middleBy = (x: number, y: number): Middle => ({
  x: near(x, GRAIN),
  y: near(y, GRAIN),
});

/** So far from its middle everything of the city counts from there, and so far apart the others lie. In metres. */
const [CITY, APART] = [40 * GRAIN, 20 * GRAIN];

/** From where the lists count that are made again for every picture: a middle that is close to the camera. */
export function middleNear(x: number, y: number): Middle {
  if (Math.abs(x) <= CITY && Math.abs(y) <= CITY) return HOME;
  return { x: near(x, APART), y: near(y, APART) };
}
