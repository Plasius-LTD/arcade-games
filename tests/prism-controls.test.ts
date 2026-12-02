import { createGameRuntime, type GameInput, type InputSampleContext } from "@plasius/game-runtime";
import type { BrowserControlSample } from "@plasius/game-runtime/browser";
import { describe, expect, it } from "vitest";
import { createPrismInputMapper } from "../src/games/prism/controls.js";
import { PRISM_PROFILES, PRISM_WORLD } from "../src/games/prism/rules.js";
import { createPrismSessionRules } from "../src/games/prism/session.js";

const neutral = (): BrowserControlSample => ({ pointer: null, direction: { x: 0, y: 0 }, buttons: 0 });
const player = { playerId: "local", sequence: -1 };
const position = (x = 0, y = 0) => ({ slot: "local", x, y });

describe("Prism mapping from released browser intentions", () => {
  it.each(["accessible", "standard", "expert"] as const)("maps touch and focused directions to equivalent %s targets", profile => {
    const map = createPrismInputMapper(profile), limits = PRISM_PROFILES[profile];
    const x = PRISM_WORLD.maximum[0] - limits.paddleX, y = PRISM_WORLD.maximum[1] - limits.paddleY;
    const pointer = map({ ...neutral(), pointer: { x: 0.25, y: -0.5 } }, player, 1, position());
    const keyboard = map({ ...neutral(), direction: { x: 1, y: -1 } }, player, 1,
      position((0.25 - PRISM_WORLD.tickSeconds) * x, (-0.5 + PRISM_WORLD.tickSeconds) * y));
    expect(pointer.axes.x).toBeCloseTo(keyboard.axes.x, 12);
    expect(pointer.axes.y).toBeCloseTo(keyboard.axes.y, 12);
    expect(pointer.axes.z).toBe(0);
    expect(pointer).toMatchObject({ tick: 1, playerId: "local", sequence: 0, buttons: 0 });
  });

  it("keeps cancelled/neutral input at the actual paddle instead of an old target", () => {
    const map = createPrismInputMapper("standard"), paddle = position(3.05, -2.15);
    expect(map(neutral(), player, 1, paddle).axes).toEqual({ x: 0.5, y: -0.5, z: 0 });
    expect(map(neutral(), player, 1, null).axes).toEqual({ x: 0, y: 0, z: 0 });
    expect(paddle).toEqual(position(3.05, -2.15));
  });

  it("bounds keyboard targets, gives an active pointer precedence and preserves semantic bits", () => {
    const map = createPrismInputMapper("standard");
    expect(map({ ...neutral(), direction: { x: 1, y: -1 }, buttons: 7 }, { ...player, sequence: 7 }, 9,
      position(6.1, -4.3))).toMatchObject({ axes: { x: 1, y: -1, z: 0 }, buttons: 7, sequence: 8, tick: 9 });
    const sample = { ...neutral(), pointer: { x: -1, y: 1 }, direction: { x: 1, y: -1 }, buttons: 1 };
    const result = map(sample, player, 1, null);
    expect(result.axes).toEqual({ x: -1, y: 1, z: 0 });
    result.axes.x = 0; expect(sample.pointer.x).toBe(-1);
  });

  it.each([null, [], {}, { ...neutral(), extra: true }, { direction: { x: 0, y: 0 }, buttons: 0 },
    { ...neutral(), pointer: { x: 2, y: 0 } }, { ...neutral(), pointer: { x: NaN, y: 0 } },
    { ...neutral(), pointer: { x: 0, y: 0, z: 0 } }, { ...neutral(), direction: null },
    { ...neutral(), direction: { x: Infinity, y: 0 } }, { ...neutral(), direction: { x: -2, y: 0 } },
    { ...neutral(), direction: { x: 0, y: 0, z: 0 } }, { ...neutral(), buttons: 8 },
    { ...neutral(), buttons: -1 }, { ...neutral(), buttons: 0.5 },
  ])("rejects invalid samples before runtime admission: %j", raw => {
    expect(() => createPrismInputMapper("standard")(raw as BrowserControlSample, player, 1, position())).toThrow();
  });

  it("rejects foreign/outside/nonfinite positions, invalid profiles and invalid tick/sequence identity", () => {
    const map = createPrismInputMapper("standard");
    for (const paddle of [position(6.2), position(0, -4.4), position(NaN), { ...position(), slot: "other" }]) {
      expect(() => map(neutral(), player, 1, paddle)).toThrow();
    }
    for (const profile of ["unknown", "__proto__", null]) expect(() => createPrismInputMapper(profile as "standard")).toThrow();
    for (const invalid of [{ ...player, sequence: Number.MAX_SAFE_INTEGER }, { ...player, sequence: -2 }, { ...player, playerId: "bad space" }]) {
      expect(() => map(neutral(), invalid, 1, position())).toThrow();
    }
    expect(() => map(neutral(), player, -1, position())).toThrow();
  });

  it("samples complete sessions through the public runtime with deterministic restore and no cancelled-input drift", () => {
    const rules = createPrismSessionRules({ mode: "tutorial", profile: "standard", slots: ["local"] });
    const map = createPrismInputMapper("standard");
    let sample = { ...neutral(), direction: { x: 1, y: 1 } };
    const sampleInput = ({ tick, players }: InputSampleContext): GameInput[] => players.map(p =>
      map(sample, p, tick, runtime.snapshot().state.core?.paddles.find(value => value.slot === p.playerId) ?? null));
    const runtime = createGameRuntime(rules, { seed: 17, players: ["local"], ports: { sampleInput } });
    runtime.advance(50); const moved = runtime.snapshot().state.core!.paddles[0]!;
    expect(moved.x).toBeCloseTo(6.1 * 0.05, 12); expect(moved.y).toBeCloseTo(4.3 * 0.05, 12);
    const saved = runtime.checkpoint(); runtime.advance(50); const next = runtime.checkpoint();
    runtime.restore(saved); runtime.advance(50); expect(runtime.checkpoint()).toEqual(next);
    sample = neutral(); runtime.advance(50);
    expect(runtime.snapshot().state.core!.paddles[0]).toEqual(JSON.parse(next.stateJson).core.paddles[0]);
    runtime.dispose();
  });
});
