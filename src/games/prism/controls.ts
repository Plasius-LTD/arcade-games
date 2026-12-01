import { createSchema, field } from "@plasius/schema";
import type { GameInput, InputSampleContext } from "@plasius/game-runtime";
import type { BrowserControlSample } from "@plasius/game-runtime/browser";
import { exact, integer, parseRecord } from "../../validation.js";
import { PRISM_PROFILES, PRISM_WORLD, type PrismPaddle, type PrismProfileId } from "./rules.js";
import { parsePrismInput } from "./session.js";

const axis = () => field.number().validator(value => Number.isFinite(value) && value >= -1 && value <= 1);
const sampleSchema = createSchema({
  pointer: field.object({ x: axis(), y: axis() }).optional(),
  direction: field.object({ x: axis(), y: axis() }), buttons: integer(0, 7),
}, "prismControlSample", exact);
const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** Private, stateless mapping. Released runtime controls own focus, capture and
 * pulses; the runtime supplies the next tick and committed input sequence.
 */
export function createPrismInputMapper(profileId: PrismProfileId) {
  if (!Object.hasOwn(PRISM_PROFILES, profileId)) throw new TypeError("invalid-prism-profile");
  const profile = PRISM_PROFILES[profileId];
  const xLimit = PRISM_WORLD.maximum[0] - profile.paddleX, yLimit = PRISM_WORLD.maximum[1] - profile.paddleY;
  return (raw: BrowserControlSample, player: InputSampleContext["players"][number], tick: number,
    paddle: Pick<PrismPaddle, "slot" | "x" | "y"> | null): GameInput => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length !== 3
      || !["pointer", "direction", "buttons"].every(key => Object.hasOwn(raw, key))) throw new TypeError("invalid-prism-controls");
    const sample = parseRecord<BrowserControlSample>({ ...raw, type: "prismControlSample", version: "1.0.0" }, sampleSchema, 1024);
    if (paddle !== null && (!paddle || paddle.slot !== player.playerId
      || !Number.isFinite(paddle.x) || Math.abs(paddle.x) > xLimit
      || !Number.isFinite(paddle.y) || Math.abs(paddle.y) > yLimit)) throw new TypeError("invalid-prism-paddle");
    const x = sample.pointer?.x ?? (paddle?.x ?? 0) / xLimit + sample.direction.x * PRISM_WORLD.tickSeconds;
    const y = sample.pointer?.y ?? (paddle?.y ?? 0) / yLimit + sample.direction.y * PRISM_WORLD.tickSeconds;
    return parsePrismInput({ type: "gameInput", version: "1.0.0", tick, playerId: player.playerId,
      sequence: player.sequence + 1, axes: { x: clamp(x), y: clamp(y), z: 0 }, buttons: sample.buttons });
  };
}
