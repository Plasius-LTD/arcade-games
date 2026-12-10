import { PRISM_BOARD_WORLD, type PrismVector } from "./rules.js";

/** Metres per game unit, shared by the camera and native scene instances. */
export const PRISM_BOARD_SCENE_SCALE = 0.25;

/** Fixed elevated view with the whole table inside the viewport on every aspect. */
export function prismBoardCamera(aspect: number) {
  if (!Number.isFinite(aspect) || aspect < 0.4 || aspect > 3) throw new TypeError("invalid-prism-viewport");
  const fov = 36, lean = 0.342, elevation = Math.sqrt(1 - lean * lean), tangent = Math.tan(fov * Math.PI / 360);
  let distance = 0;
  for (const x of [-7.6, 7.6]) for (const z of [-9.6, 9.6]) {
    distance = Math.max(distance, Math.abs(x) / (tangent * aspect * 0.88) + lean * z,
      Math.abs(z * elevation) / (tangent * 0.88) + lean * z);
  }
  return { eye: [0, distance * elevation * PRISM_BOARD_SCENE_SCALE, distance * lean * PRISM_BOARD_SCENE_SCALE] as PrismVector,
    target: [0, 0, 0] as PrismVector, fov };
}

/** Horizontal normalized screen coordinate of the paddle's furthest centre.
 * Direct touch follows the board projection, independently of unused canvas space.
 */
export function prismBoardPointerRange(aspect: number, paddleHalfWidth: number): number {
  const camera = prismBoardCamera(aspect), distance = Math.hypot(...camera.eye);
  const depth = distance + PRISM_BOARD_WORLD.paddleZ * PRISM_BOARD_SCENE_SCALE * camera.eye[2] / distance;
  return (PRISM_BOARD_WORLD.maximum[0] - paddleHalfWidth) * PRISM_BOARD_SCENE_SCALE
    / (depth * Math.tan(camera.fov * Math.PI / 360) * aspect);
}
