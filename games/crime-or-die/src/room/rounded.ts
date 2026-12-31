/** Numbers as they go out to the pages and into a save. */

export const cm = (v: number) => Math.round(v * 100) / 100;
/** After a long drive the turns add up. */
export const turned = (dir: number) => cm(dir % (Math.PI * 2));
