import { createGameRuntime, type GameInput, type InputSampleContext } from "@plasius/game-runtime";
import type { BrowserControlSample } from "@plasius/game-runtime/browser";
import { describe, expect, it } from "vitest";
import { createPrismInputMapper, type PrismControlContext } from "../src/games/prism/controls.js";
import { PRISM_PROFILES, PRISM_WORLD } from "../src/games/prism/rules.js";
import { createPrismSessionRules } from "../src/games/prism/session.js";

type Phase = PrismControlContext["phase"];
type NativeSample = BrowserControlSample;
type Context = PrismControlContext;
const mapper = (profile: Parameters<typeof createPrismInputMapper>[0] = "standard") => createPrismInputMapper(profile);
const neutral = (): NativeSample => ({ pointer: null, direction: { x: 0, y: 0 }, buttons: 0,
  gesture: { tap: false, swipe: null } });
const player = { playerId: "local", sequence: -1 };
const paddle = { slot: "local", x: 3.05, y: -2.15 };

describe("native Prism playfield intentions", () => {
  it.each([["ready", 1], ["complete", 2], ["lost", 4], ["playing", 0], ["preparing", 0], ["finished", 0]] as const)(
    "maps a tap in %s to only the current action", (phase, buttons) => {
      const sample = { ...neutral(), gesture: { tap: true, swipe: null } };
      expect(mapper()(sample, player, 1, paddle, { phase })).toMatchObject({ buttons, axes: { x: 0.5, y: -0.5, z: 0 } });
      expect(sample.gesture.tap).toBe(true);
    });

  it("keeps semantic controls independent and never interprets an uncontextualized tap as a serve", () => {
    const sample = { ...neutral(), gesture: { tap: true, swipe: null }, buttons: 4 };
    expect(mapper()(sample, player, 1, paddle).buttons).toBe(4);
    expect(mapper()(sample, player, 1, paddle, { phase: "complete" }).buttons).toBe(6);
    expect(mapper()(neutral(), player, 1, paddle, { phase: "ready" }).buttons).toBe(0);
  });

  it.each(["left", "right", "up", "down"] as const)("uses the direct %s swipe target without inventing directional key input", swipe => {
    const sample = { ...neutral(), pointer: { x: -0.7, y: 0.8 }, gesture: { tap: false, swipe } };
    expect(mapper()(sample, player, 1, paddle, { phase: "ready", tilt: { x: 1, y: -1, rotation: 1 } }))
      .toMatchObject({ axes: { x: -0.7, y: 0.8, z: 0 }, buttons: 0 });
    expect(sample.direction).toEqual({ x: 0, y: 0 });
  });

  it.each(["accessible", "standard", "expert"] as const)("steers the %s paddle continuously, and holds position at neutral tilt", profile => {
    const map = mapper(profile), limits = PRISM_PROFILES[profile];
    const position = { slot: "local", x: (PRISM_WORLD.maximum[0] - limits.paddleX) / 2,
      y: -(PRISM_WORLD.maximum[1] - limits.paddleY) / 2 };
    const context: Context = { phase: "playing", tilt: { x: -0.5, y: 0.25, rotation: 1 } };
    const actual = map(neutral(), player, 1, position, context);
    expect(actual.axes.x).toBeCloseTo(0.5 - PRISM_WORLD.tickSeconds * 0.5, 12);
    expect(actual.axes.y).toBeCloseTo(-0.5 + PRISM_WORLD.tickSeconds * 0.25, 12);
    expect(actual.axes.z).toBe(0);
    expect(map(neutral(), player, 1, position, { phase: "playing", tilt: { x: 0, y: 0, rotation: -1 } }).axes)
      .toEqual({ x: 0.5, y: -0.5, z: 0 });
    expect(map(neutral(), player, 1, position, { phase: "playing", tilt: null }).axes)
      .toEqual({ x: 0.5, y: -0.5, z: 0 });
    expect(context.tilt).toEqual({ x: -0.5, y: 0.25, rotation: 1 });
  });

  it("lets focused keyboard direction override tilt per axis without compromising touch priority", () => {
    const context: Context = { phase: "playing", tilt: { x: -1, y: 0.5, rotation: 0 } };
    const sample = { ...neutral(), direction: { x: 1, y: 0 } };
    const output = mapper()(sample, player, 1, paddle, context);
    expect(output.axes.x).toBeCloseTo(0.5 + PRISM_WORLD.tickSeconds, 12);
    expect(output.axes.y).toBeCloseTo(-0.5 + PRISM_WORLD.tickSeconds * 0.5, 12);
    expect(mapper()({ ...sample, pointer: { x: -1, y: 1 } }, player, 1, paddle, context).axes).toEqual({ x: -1, y: 1, z: 0 });
  });

  it("bounds tilt targets and accepts initial preparation with no paddle", () => {
    const context: Context = { phase: "preparing", tilt: { x: 1, y: -1, rotation: 0 } };
    expect(mapper()(neutral(), player, 1, { slot: "local", x: 6.1, y: -4.3 }, context).axes)
      .toEqual({ x: 1, y: -1, z: 0 });
    expect(mapper()(neutral(), player, 1, null, context).axes)
      .toEqual({ x: PRISM_WORLD.tickSeconds, y: -PRISM_WORLD.tickSeconds, z: 0 });
  });

  it.each([null, undefined, {}, { tap: true }, { tap: 1, swipe: null }, { tap: false, swipe: "diagonal" },
    { tap: false, swipe: null, key: "ArrowLeft" }, { tap: true, swipe: "left" }, []].map(value => [value]))("rejects malformed gesture %j", gesture => {
    expect(() => mapper()({ ...neutral(), gesture } as NativeSample, player, 1, paddle, { phase: "ready" })).toThrow();
  });

  it.each([null, [], {}, { phase: "unknown" }, { phase: "__proto__" }, { phase: "ready", raw: 1 },
    { phase: "ready", tilt: {} }, { phase: "ready", tilt: { x: 0, y: 0 } },
    { phase: "ready", tilt: { x: 2, y: 0, rotation: 0 } }, { phase: "ready", tilt: { x: 0, y: -2, rotation: 0 } },
    { phase: "ready", tilt: { x: 0, y: 0, rotation: NaN } }, { phase: "ready", tilt: { x: Infinity, y: 0, rotation: 0 } },
    { phase: "ready", tilt: { x: 0, y: 0, rotation: 2 } }, { phase: "ready", tilt: { x: 0, y: 0, rotation: 0, alpha: 3 } },
  ].map(value => [value]))("rejects malformed phase/sensor context %j", context => {
    const legacy: BrowserControlSample = { pointer: null, direction: { x: 0, y: 0 }, buttons: 0 };
    expect(() => mapper()(legacy, player, 1, paddle, context as Context)).toThrow();
  });

  it("uses real fixed ticks for tilt, tap-to-serve and deterministic restore without serializing sensor data", () => {
    const rules = createPrismSessionRules({ mode: "tutorial", profile: "standard", slots: ["local"] });
    const map = mapper(); let tap = false, tilted = true;
    const sampleInput = ({ tick, players }: InputSampleContext): GameInput[] => {
      const state = runtime.snapshot().state, sample = { ...neutral(), gesture: { tap, swipe: null } }; tap = false;
      return players.map(p => map(sample, p, tick, state.core?.paddles.find(value => value.slot === p.playerId) ?? null,
        { phase: rules.inspect(state).phase as Phase, tilt: tilted ? { x: 1, y: -0.5, rotation: 0 } : null }));
    };
    const runtime = createGameRuntime(rules, { seed: 17, players: ["local"], ports: { sampleInput } });
    runtime.advance(50); const moved = runtime.snapshot().state.core!.paddles[0]!;
    expect(moved.x).toBeCloseTo(6.1 * 0.05, 12); expect(moved.y).toBeCloseTo(-4.3 * 0.025, 12);
    const checkpoint = runtime.checkpoint();
    tap = true; runtime.advance(1000 / 60); expect(runtime.snapshot().state.core!.phase).toBe("playing");
    const next = runtime.checkpoint(); runtime.restore(checkpoint); tap = true; runtime.advance(1000 / 60);
    expect(runtime.checkpoint()).toEqual(next);
    expect(JSON.stringify(next)).not.toMatch(/"(?:tilt|gesture|alpha|beta|gamma|rotation)"/);
    tilted = false; runtime.advance(50);
    const previous = JSON.parse(next.stateJson).core.paddles[0];
    expect(runtime.snapshot().state.core!.paddles[0]).toMatchObject({ x: previous.x, y: previous.y, pressed: false });
    runtime.dispose();
  });
});
