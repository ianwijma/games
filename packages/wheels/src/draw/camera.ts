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
