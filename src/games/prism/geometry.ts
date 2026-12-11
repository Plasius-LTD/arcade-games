import type { GameSceneInstance } from "@plasius/gpu-shared/game-scene";
import type { PrismBox, PrismVector } from "./rules.js";

/** Game-owned mesh authoring shared by the board and legacy preview. */
export type Colour = readonly [number, number, number];
export const add = (a: readonly number[], b: readonly number[], amount = 1): PrismVector =>
  [a[0]! + b[0]! * amount, a[1]! + b[1]! * amount, a[2]! + b[2]! * amount];
export const cross = (a: readonly number[], b: readonly number[]): PrismVector =>
  [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
export const mirror = ([x, y, z]: readonly number[]): PrismVector => [x!, y!, -z!];
export const centre = (bounds: PrismBox): PrismVector => bounds.min.map((v, i) => (v + bounds.max[i]!) / 2) as PrismVector;
export const halfSize = (bounds: PrismBox): PrismVector => bounds.min.map((v, i) => (bounds.max[i]! - v) / 2) as PrismVector;

export function triangle(output: number[], a: PrismVector, b: PrismVector, c: PrismVector, colour: Colour) {
  // Logical forward becomes native -Z; reverse winding with the reflection.
  const points = [mirror(a), mirror(c), mirror(b)];
  const n = cross(add(points[1]!, points[0]!, -1), add(points[2]!, points[0]!, -1));
  const length = Math.hypot(...n), normal = n.map(v => v / length);
  for (const point of points) output.push(...point, ...normal, ...colour, 0.65, 0.05, 0);
}

export function cuboid(output: number[], origin: PrismVector, half: PrismVector, colour: Colour) {
  const points = Array.from({ length: 8 }, (_, i) => origin.map((v, axis) => v + half[axis]! * ((i & (1 << axis)) ? 1 : -1)) as PrismVector);
  for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3]]) {
    triangle(output, points[a!]!, points[b!]!, points[c!]!, colour);
    triangle(output, points[a!]!, points[c!]!, points[d!]!, colour);
  }
}

export function frame(output: number[], origin: PrismVector, half: PrismVector, thickness: number, colour: Colour) {
  for (let axis = 0; axis < 3; axis++) {
    const across = (axis + 1) % 3, vertical = (axis + 2) % 3;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const at: PrismVector = [...origin], size: PrismVector = [thickness, thickness, thickness];
      at[across]! += a * (half[across]! - thickness); at[vertical]! += b * (half[vertical]! - thickness);
      size[axis] = half[axis]!;
      cuboid(output, at, size, colour);
    }
  }
}

export const instance = (id: string, meshId: string, position: PrismVector): GameSceneInstance => ({
  id, meshId, position: mirror(position), scale: 1,
  basis: { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] },
});

