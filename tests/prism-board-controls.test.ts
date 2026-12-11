import { expect, it } from "vitest";
import { createPrismInputMapper } from "../src/games/prism/controls.js";
import { prismBoardCamera, PRISM_BOARD_SCENE_SCALE as SCALE } from "../src/games/prism/board-viewport.js";
import { PRISM_BOARD_WORLD, PRISM_PROFILES } from "../src/games/prism/rules.js";

const player = { playerId: "local", sequence: 0 }, paddle = { slot: "local", x: 0, y: 0 };
const sample = { pointer: null, direction: { x: 0, y: 0 }, buttons: 0 };

it.each([0.4, 390 / 844, 1024 / 1318, 1366 / 976, 3])("places the paddle directly under the touch in aspect %s", aspect => {
  for (const profile of ["accessible", "standard", "expert"] as const) {
    const map = createPrismInputMapper(profile), camera = prismBoardCamera(aspect);
    const distance = Math.hypot(...camera.eye), limit = 7 - PRISM_PROFILES[profile].paddleX;
    for (const worldX of [-limit, -limit / 2, 0, limit / 2, limit]) {
      const depth = distance + PRISM_BOARD_WORLD.paddleZ * SCALE * camera.eye[2] / distance;
      const screenX = worldX * SCALE / (depth * Math.tan(camera.fov * Math.PI / 360) * aspect);
      const input = map({ ...sample, pointer: { x: screenX, y: 0.8 } }, player, 1, paddle, { phase: "playing", boardAspect: aspect });
      expect(input.axes.x * limit).toBeCloseTo(worldX, 12); expect(input.axes.y).toBe(0);
    }
    for (const x of [-1, 1]) expect(map({ ...sample, pointer: { x, y: -1 } }, player, 1, paddle,
      { phase: "ready", boardAspect: aspect }).axes.x).toBe(x);
  }
});

it("keeps keyboard and tilt independent of board scale and rejects invalid viewport context", () => {
  const map = createPrismInputMapper("standard");
  for (const boardAspect of [0.4, 3]) {
    const context = { phase: "playing" as const, boardAspect, tilt: { x: 1, y: 1, rotation: 0 } };
    expect(map(sample, player, 1, paddle, context).axes).toEqual({ x: 1 / 60, y: 0, z: 0 });
    expect(map({ ...sample, direction: { x: -1, y: -1 } }, player, 1, paddle, context).axes).toEqual({ x: -1 / 60, y: 0, z: 0 });
  }
  for (const boardAspect of [NaN, Infinity, 0.39, 3.01]) expect(() => map(sample, player, 1, paddle,
    { phase: "playing", boardAspect })).toThrow();
});
