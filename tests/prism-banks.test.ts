import { describe, expect, it } from "vitest";
import { createPrismBankRules } from "../src/games/prism/banks.js";
import { createPrismRules, type PrismStage } from "../src/games/prism/rules.js";
import { readPrismChallenge } from "../src/games/prism/challenges.js";
import { completePrismChallenge } from "./helpers/prism-completion.js";
import { applyPrismChallengeMastery, createPrismMasteryProgress, inspectPrismMastery } from "../src/games/prism/mastery.js";

const content = (): PrismStage => ({ type: "prismStage", version: "1.0.0", id: "bank-fixture", targets: [
  { id: "armour", bounds: { min: [-0.5, 1.5, 4.5], max: [0.5, 2.5, 5.5] }, health: 2, opens: ["gate"] },
  { id: "far", bounds: { min: [2.5, -1.5, 9.5], max: [3.5, -0.5, 10.5] }, health: 1, opens: [] },
], barriers: [{ id: "gate", bounds: { min: [2.5, -1.5, 6.5], max: [3.5, -0.5, 7.5] }, motion: null }], fields: [] });

describe("controlled bank facts from actual ordered rule events", () => {
  it("requires paddle return then side wall then damage and cannot count repeated walls or later direct hits", () => {
    const rules = createPrismBankRules(content(), ["one"], "standard"), ordinary = createPrismRules(content(), ["one"], "standard");
    let state = rules.initialState(), trace = rules.initialTrace();
    state.phase = "playing"; state.ball.position = [0.6, 0, -9.55]; state.ball.velocity = [0, 0, -9];
    let result = rules.step(state, trace, []);
    expect(result.state).toEqual(ordinary.step(state, [])); expect(result.trace).toMatchObject({ armed: true, banked: false, hits: 0 });
    for (let i = 0; i < 2; i++) {
      state = result.state; trace = result.trace;
      state.ball.position = [6.81, 0, -2]; state.ball.velocity = [Math.sqrt(77), 0, 2];
      result = rules.step(state, trace, []);
      expect(result.trace).toMatchObject({ armed: true, banked: true, hits: 0 });
    }
    state = result.state; trace = result.trace; state.ball.position = [0, 2, 4.3]; state.ball.velocity = [0, 0, 9];
    result = rules.step(state, trace, []);
    expect(result.trace).toMatchObject({ armed: false, banked: false, hits: 1 });
    state = result.state; trace = result.trace; state.ball.position = [0, 2, 4.3]; state.ball.velocity = [0, 0, 9];
    expect(rules.step(state, trace, []).trace.hits).toBe(1);
  });

  it("does not credit a side wall before a controlled paddle return", () => {
    const rules = createPrismBankRules(content(), ["one"], "standard");
    let state = rules.initialState(); state.phase = "playing"; state.ball.position = [6.81, 0, -2]; state.ball.velocity = [Math.sqrt(77), 0, 2];
    const wall = rules.step(state, rules.initialTrace(), []);
    expect(wall.trace).toMatchObject({ armed: false, banked: false, hits: 0 });
    state = wall.state; state.ball.position = [0, 2, 4.3]; state.ball.velocity = [0, 0, 9];
    expect(rules.step(state, wall.trace, []).trace.hits).toBe(0);
  });

  it.each([
    { kind: "barrier", position: [3, -1, 6.3], velocity: [0, 0, 9] },
    { kind: "rear wall", position: [0, 0, 13.81], velocity: [0, 0, 9] },
    { kind: "paddle side", position: [1.09, 0, -10], velocity: [-Math.sqrt(77), 0, 2] },
    { kind: "drain", position: [5, 0, -12.8], velocity: [0, 0, -9] },
  ])("ends an armed bank on $kind", ({ position, velocity }) => {
    const rules = createPrismBankRules(content(), ["one"], "standard");
    const state = rules.initialState(); state.phase = "playing"; state.tick = 10; state.paddleHits = [1];
    state.ball = { position: position as [number, number, number], velocity: velocity as [number, number, number] };
    const trace = { ...rules.initialTrace(), tick: 10, armed: true, banked: true };
    const result = rules.step(state, trace, []);
    expect(result.trace).toMatchObject({ armed: false, banked: false, hits: 0 });
  });

  it("binds detached trace to the exact stage, profile, roster, tick and possible counters", () => {
    const rules = createPrismBankRules(content(), ["one"], "standard"), state = rules.initialState(), trace = rules.initialTrace();
    expect(rules.parseTrace(JSON.stringify(trace), JSON.stringify(state))).toEqual(trace);
    for (const patch of [{ stageId: "foreign" }, { profile: "expert" }, { slots: ["two"] }, { tick: 1 }, { hits: 1 },
      { hits: -1 }, { armed: true }, { banked: true }, { extra: true }, { version: "2.0.0" }])
      expect(() => rules.parseTrace({ ...trace, ...patch }, state)).toThrow();
    const active = rules.initialState(); active.phase = "playing"; active.tick = 10; active.ball.velocity = [0, 0, 9];
    expect(() => rules.parseTrace({ ...trace, tick: 10, armed: true }, active)).toThrow();
    active.paddleHits = [1];
    expect(() => rules.parseTrace({ ...trace, tick: 10, banked: true }, active)).toThrow();
    expect(() => rules.parseTrace({ ...trace, tick: 10, hits: 1 }, active)).toThrow();
    const parsed = rules.parseTrace(trace, state); parsed.slots[0] = "changed";
    expect(rules.initialTrace().slots).toEqual(["one"]);
    expect(() => rules.step(state, trace, [{ slot: "one", x: 9, y: 0, launch: false }])).toThrow();
  });

  it("preserves real authored completion and bank trace through a mid-play JSON restore", () => {
    const stage = readPrismChallenge("pb-04"), rules = createPrismBankRules(stage, ["one"], "standard");
    let trace = rules.initialTrace();
    const result = completePrismChallenge(stage, "standard", ["one"], -1, (before, commands, after) => {
      const actual = rules.step(before, trace, commands);
      expect(actual.state).toEqual(after);
      expect(rules.step(JSON.stringify(before), JSON.stringify(trace), commands)).toEqual(actual);
      trace = actual.trace;
    });
    expect(result.final.phase).toBe("stage-complete"); expect(trace.hits).toBeGreaterThan(0);
    expect(trace).toMatchObject({ tick: result.final.tick, armed: false, banked: false });
    expect(rules.step(result.final, trace, [])).toEqual({ state: result.final, trace, events: [] });
    const applied = applyPrismChallengeMastery(createPrismMasteryProgress(), "pb-04", ["one"], "standard", result.final, trace);
    expect(applied.progress.records[0]!.banked).toBe(true);
    expect(inspectPrismMastery(applied.progress).find(g => g.id === "bank-circuit")!.current).toBe(1);
  }, 120_000);
});
