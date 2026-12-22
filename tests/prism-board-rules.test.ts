import { describe, expect, it } from "vitest";
import { createPrismRules, parsePrismStage, PRISM_PROFILES, type PrismProfileId, type PrismStage } from "../src/games/prism/rules.js";

const board = (): PrismStage & { layout: "board" } => ({
  type: "prismStage", version: "1.0.0", id: "board-regression", layout: "board",
  targets: [{ id: "brick", bounds: { min: [-1, -0.45, 5], max: [1, 0.45, 6] }, health: 2, opens: [] }],
  barriers: [], fields: [],
});

describe("readable board gameplay", () => {
  it("admits a planar board while keeping legacy chamber stages valid", () => {
    expect(parsePrismStage(board())).toEqual(board());
    const { layout: _layout, ...legacy } = board();
    expect(parsePrismStage(legacy)).toEqual(legacy);
  });

  it.each(Object.keys(PRISM_PROFILES) as PrismProfileId[])("keeps all %s play on the board despite two-axis controller samples", profile => {
    const rules = createPrismRules(board(), ["p1"], profile);
    let state = rules.initialState();
    for (let tick = 0; tick < 240; tick++) {
      state = rules.step(state, [{ slot: "p1", x: Math.sin(tick / 35), y: tick % 2 ? -1 : 1, launch: tick === 1 }]);
      expect(state.paddles[0]!.y).toBe(0);
      expect(state.ball.position[1]).toBe(0);
      expect(state.ball.velocity[1]).toBe(0);
    }
    expect(state.tick).toBeGreaterThan(1);
  });

  it("rejects off-plane checkpoints rather than silently snapping restored play", () => {
    const rules = createPrismRules(board(), ["p1"], "standard");
    const state = rules.step(rules.initialState(), [{ slot: "p1", x: 0, y: 0, launch: true }]);
    for (const change of [
      (s: typeof state) => { s.paddles[0]!.y = 0.1; },
      (s: typeof state) => { s.ball.position[1] = 0.1; },
      (s: typeof state) => { s.ball.velocity = [0, 1, Math.sqrt(80)]; },
    ]) { const altered = structuredClone(state); change(altered); expect(() => rules.parseState(altered)).toThrow(); }
  });

  it("rejects unreachable height, vertical currents and moving gates that leave the plane", () => {
    const high = board(); high.targets[0]!.bounds.min[1] = 1; high.targets[0]!.bounds.max[1] = 2;
    expect(() => parsePrismStage(high)).toThrow();
    const force = board(); force.fields.push({ id: "current", bounds: { min: [-2, -1, 0], max: [2, 1, 3] }, force: [0, 1, 0] });
    expect(() => parsePrismStage(force)).toThrow();
    const gate = board(); gate.barriers.push({ id: "gate", bounds: { min: [-1, -1, 0], max: [1, 1, 1] }, motion: { axis: 1, travel: 1, periodTicks: 240, phaseTicks: 0 } });
    expect(() => parsePrismStage(gate)).toThrow();
  });

  it.each([-0.5, 0.5])("lets a paddle contact at %s aim the next return across the visible board", x => {
    const rules = createPrismRules(board(), ["p1"], "standard");
    const state = rules.initialState(); state.tick = 1; state.phase = "playing";
    state.ball = { position: [x, 0, -6.45], velocity: [0, 0, -9] };
    const result = rules.stepWithEvents(state, [{ slot: "p1", x: 0, y: 1, launch: false }]);
    expect(result.events).toContainEqual({ kind: "paddle-return", slot: "p1" });
    expect(Math.sign(result.state.ball.velocity[0])).toBe(Math.sign(x));
    expect(result.state.ball.velocity[1]).toBe(0);
    expect(result.state.ball.velocity[2]).toBeGreaterThan(0);
  });
});

describe("masonry openings", () => {
  it.each(["window", "door-open", "door-shut"] as const)("resolves a %s without losing deterministic progress", kind => {
    const stage = board();
    const target = { ...stage.targets[0]!, kind, health: kind === "door-shut" ? 2 : 1 };
    stage.targets = [target, { id: "rear", bounds: { min: [-1, -0.45, 6.8], max: [1, 0.45, 7.4] }, health: 1, opens: [] }];
    const rules = createPrismRules(stage, ["p1"], "standard");
    const before = rules.initialState();
    before.tick = 1; before.phase = "playing";
    before.ball = { position: [0, 0, 4.75], velocity: [0, 0, 9] };
    const contact = rules.step(before, []);
    expect(rules.step(before, [])).toEqual(contact);
    if (kind === "door-shut") {
      expect(contact.health[0]!.remaining).toBe(1);
      expect(contact.ball.velocity[2]).toBe(-9);
      const second = rules.step({ ...contact, ball: before.ball }, []);
      expect(second.health[0]!.remaining).toBe(0);
      expect(second.ball.velocity[2]).toBe(-9);
    } else {
      expect(contact.health[0]!.remaining).toBe(0);
      expect(contact.ball.velocity).toEqual([0, 0, 9]);
      expect(contact.ball.position[2]).toBeCloseTo(4.90, 9);
      let through = rules.parseState(JSON.parse(JSON.stringify(contact)));
      for (let tick = 0; tick < 20 && through.phase === "playing"; tick++) through = rules.step(through, []);
      expect(through.phase).toBe("stage-complete");
      expect(through.health[1]!.remaining).toBe(0);
    }
  });
});
