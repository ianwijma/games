/** Looks at a part of the stage from the same side as the camera that sees everything. */
import { type Camera, fitCamera, type Point, type Screen, times, type View } from "@games/stage";

/** The same camera, moved over the floor. */
export function moved(camera: Camera, x: number, z: number): Camera {
  const back = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, 0, -z, 1]);
  return {
    ...camera,
    matrix: times(camera.matrix, back),
    eye: [camera.eye[0] + x, camera.eye[1], camera.eye[2] + z],
    onScreen: ([px, py, pz]) => camera.onScreen([px - x, py, pz - z]),
    across: (sx, sy, z2) => camera.across(sx, sy, z2 - z) + x,
  };
}

/** Something to look at: `show` are points around `at`, and all of them have to be in the picture. */
export interface Shot {
  /** How far the camera looks down, in degrees: 90 is straight from above. */
  tilt: number;
  at: Point;
  show: readonly Point[];
}
/** On the way from one to the other, for a part of it. They need as many points as each other. */
export function between(a: Shot, b: Shot, part: number): Shot {
  const mix = (p: number, q: number) => p + (q - p) * part;
  const point = (p: Point, q: Point): Point => [mix(p[0], q[0]), mix(p[1], q[1]), mix(p[2], q[2])];
  return {
    tilt: mix(a.tilt, b.tilt),
    at: point(a.at, b.at),
    show: a.show.map((p, k) => point(p, b.show[k] ?? p)),
  };
}
/** The camera that sees all of a shot, as close as it can. `wide`: how wide it sees, as in the look. */
export const cameraOf = (
  { tilt, at: [x, y, z], show }: Shot,
  wide: number,
  screen: Screen,
): Camera =>
  moved(
    fitCamera({ tilt, wide, show: show.map(([a, b, c]): Point => [a, b + y, c]) }, screen),
    x,
    z,
  );

/**
 * So much closer than `view` (1 is as it is, 2 is twice as big), with this point where the middle was. It
 * never comes further down or up: only closer.
 */
export function closer(view: View, screen: Screen, zoom: number, [x, y, z]: Point): Camera {
  const show = view.show.map(
    (p): Point => [p[0] / zoom, p[1] / zoom + y * (1 - 1 / zoom), p[2] / zoom],
  );
  return moved(fitCamera({ ...view, show }, screen), x, z);
}
