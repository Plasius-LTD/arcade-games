import { createSchema, field } from "@plasius/schema";
import type { GameInput, InputSampleContext } from "@plasius/game-runtime";
import type { BrowserControlSample, BrowserTiltSample } from "@plasius/game-runtime/browser";
import { exact, integer, parseRecord } from "../../validation.js";
import { PRISM_PROFILES, PRISM_WORLD, type PrismPaddle, type PrismProfileId } from "./rules.js";
import { parsePrismInput } from "./session.js";
import { prismBoardPointerRange } from "./board-viewport.js";

const axis = () => field.number().validator(value => Number.isFinite(value) && value >= -1 && value <= 1);
const sampleSchema = createSchema({
  pointer: field.object({ x: axis(), y: axis() }).optional(),
  direction: field.object({ x: axis(), y: axis() }), buttons: integer(0, 7),
  gesture: field.object({ tap: field.boolean(), swipe: field.string().enum(["left", "right", "up", "down"]).optional() }).optional(),
}, "prismControlSample", exact);
const actions = { preparing: 0, ready: 1, playing: 0, complete: 2, lost: 4, finished: 0 } as const;
/** Validated current game phase and optional normalized sensor intentions. */
export interface PrismControlContext {
  phase: keyof typeof actions;
  tilt?: BrowserTiltSample | null;
  boardAspect?: number;
}
const contextSchema = createSchema({
  phase: field.string().enum(Object.keys(actions)),
  tilt: field.object({ x: axis(), y: axis(), rotation: axis() }).optional(),
  boardAspect: field.number().validator(value => Number.isFinite(value) && value >= 0.4 && value <= 3).optional(),
}, "prismControlContext", exact);
const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** Private, stateless mapping. Released runtime controls own gestures, sensors,
 * focus and capture. Touch sets a direct target; keyboard/tilt steer continuously.
 * A tap invokes only the supplied phase's action; no context means no tap action.
 * The runtime supplies the next tick and committed input sequence.
 */
export function createPrismInputMapper(profileId: PrismProfileId) {
  if (!Object.hasOwn(PRISM_PROFILES, profileId)) throw new TypeError("invalid-prism-profile");
  const profile = PRISM_PROFILES[profileId];
  const xLimit = PRISM_WORLD.maximum[0] - profile.paddleX, yLimit = PRISM_WORLD.maximum[1] - profile.paddleY;
  return (raw: BrowserControlSample, player: InputSampleContext["players"][number], tick: number,
    paddle: Pick<PrismPaddle, "slot" | "x" | "y"> | null, rawContext?: PrismControlContext): GameInput => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)
      || Object.keys(raw).length !== (Object.hasOwn(raw, "gesture") ? 4 : 3)
      || !["pointer", "direction", "buttons"].every(key => Object.hasOwn(raw, key))) throw new TypeError("invalid-prism-controls");
    if (Object.hasOwn(raw, "gesture") && (!raw.gesture || Array.isArray(raw.gesture)
      || Object.keys(raw.gesture).length !== 2 || !Object.hasOwn(raw.gesture, "tap") || !Object.hasOwn(raw.gesture, "swipe")
      || raw.gesture.swipe === undefined || (raw.gesture.tap && raw.gesture.swipe !== null))) throw new TypeError("invalid-prism-gesture");
    const sample = parseRecord<BrowserControlSample>({ ...raw, type: "prismControlSample", version: "1.0.0" }, sampleSchema, 1024);
    let context: PrismControlContext | undefined;
    if (rawContext !== undefined) {
      if (!rawContext || typeof rawContext !== "object" || Array.isArray(rawContext) || !Object.hasOwn(rawContext, "phase")
        || Object.keys(rawContext).some(key => !["phase", "tilt", "boardAspect"].includes(key))) throw new TypeError("invalid-prism-control-context");
      context = parseRecord<PrismControlContext>({ ...rawContext, type: "prismControlContext", version: "1.0.0" }, contextSchema, 1024);
    }
    if (paddle !== null && (!paddle || paddle.slot !== player.playerId
      || !Number.isFinite(paddle.x) || Math.abs(paddle.x) > xLimit
      || !Number.isFinite(paddle.y) || Math.abs(paddle.y) > yLimit)) throw new TypeError("invalid-prism-paddle");
    const dx = sample.direction.x || context?.tilt?.x || 0, dy = sample.direction.y || context?.tilt?.y || 0;
    const boardAspect = context?.boardAspect, board = boardAspect != null;
    const pointerRange = board ? prismBoardPointerRange(boardAspect, profile.paddleX) : 1;
    const x = sample.pointer ? sample.pointer.x / pointerRange : (paddle?.x ?? 0) / xLimit + dx * PRISM_WORLD.tickSeconds;
    const y = board ? 0 : sample.pointer?.y ?? (paddle?.y ?? 0) / yLimit + dy * PRISM_WORLD.tickSeconds;
    const tap = context && sample.gesture?.tap ? actions[context.phase] : 0;
    return parsePrismInput({ type: "gameInput", version: "1.0.0", tick, playerId: player.playerId,
      sequence: player.sequence + 1, axes: { x: clamp(x), y: clamp(y), z: 0 }, buttons: sample.buttons | tap });
  };
}
