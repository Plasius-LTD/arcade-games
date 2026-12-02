import { describe, expect, it } from "vitest";
import { createPrismRules, type PrismBox, type PrismStage, type PrismState } from "../src/games/prism/rules.js";

const box = (x: number, y: number, z: number): PrismBox => ({ min: [x - 0.5, y - 0.5, z - 0.5], max: [x + 0.5, y + 0.5, z + 0.5] });
const stage = (): PrismStage => ({ type: "prismStage", version: "1.0.0", id: "event-room", targets: [
  { id: "armour", bounds: box(0, 2, 5), health: 2, opens: ["gate"] },
  { id: "near", bounds: box(-3, -2, 0), health: 1, opens: [] },
], barriers: [{ id: "gate", bounds: box(3, -1, 7), motion: null }], fields: [] });
function moving(rules: ReturnType<typeof createPrismRules>, position: PrismState["ball"]["position"], velocity: PrismState["ball"]["velocity"]) {
  const state = rules.initialState(); state.phase = "playing"; state.ball = { position, velocity }; return state;
}
function checkedStep(rules: ReturnType<typeof createPrismRules>, state: PrismState) {
  const expected = rules.step(state, []), result = rules.stepWithEvents(state, []);
  expect(result.state).toEqual(expected); expect(result.events.length).toBeLessThanOrEqual(10);
  expect(rules.stepWithEvents(rules.parseState(JSON.stringify(state)), [])).toEqual(result);
  return result;
}

describe("bounded game-owned collision feedback", () => {
  it("emits launch only on the actual launch edge and owns each result", () => {
    const rules = createPrismRules(stage(), ["one"], "standard"), initial = rules.initialState();
    expect(rules.stepWithEvents(initial, []).events).toEqual([]);
    const commands = [{ slot: "one", x: 0, y: 0, launch: true }];
    const result = rules.stepWithEvents(initial, commands);
    expect(result.events).toEqual([{ kind: "launch" }]); expect(result.state).toEqual(rules.step(initial, commands));
    result.events.length = 0; result.state.ball.position[0] = 99;
    expect(rules.stepWithEvents(initial, commands).events).toEqual([{ kind: "launch" }]);
    expect(initial).toEqual(rules.initialState());
    expect(() => rules.stepWithEvents(initial, [{ ...commands[0]!, x: 2 }])).toThrow();
  });

  it("emits armour damage once and detached relay openings only on destruction", () => {
    const rules = createPrismRules(stage(), ["one"], "standard");
    let state = moving(rules, [0, 2, 4.3], [0, 0, 9]);
    const first = checkedStep(rules, state);
    expect(first.events).toEqual([{ kind: "target", targetId: "armour", remainingHealth: 1, opened: [] }]);
    state = first.state; state.ball.position = [0, 2, 4.3]; state.ball.velocity = [0, 0, 9];
    const second = checkedStep(rules, state);
    expect(second.events).toEqual([{ kind: "target", targetId: "armour", remainingHealth: 0, opened: ["gate"] }]);
    const event = second.events[0]!; if (event.kind === "target") event.opened.push("invented");
    expect(rules.stepWithEvents(state, []).events).toEqual([{ kind: "target", targetId: "armour", remainingHealth: 0, opened: ["gate"] }]);
    const after = second.state; after.ball.position = [3, -1, 6.3]; after.ball.velocity = [0, 0, 9];
    expect(checkedStep(rules, after).events).toEqual([]);
  });

  it("keeps target and completion ordering, with no events on terminal repeats", () => {
    const content = stage(); content.targets = [content.targets[1]!]; content.barriers = [];
    const rules = createPrismRules(content, ["one"], "standard");
    const result = checkedStep(rules, moving(rules, [-3, -2, -0.7], [0, 0, 9]));
    expect(result.events).toEqual([{ kind: "target", targetId: "near", remainingHealth: 0, opened: [] }, { kind: "complete" }]);
    expect(rules.stepWithEvents(result.state, [])).toEqual({ state: result.state, events: [] });
  });

  it("distinguishes all reflected walls and emits nothing for a separating contact", () => {
    const rules = createPrismRules(stage(), ["one"], "standard");
    for (const [axis, sign] of [[0, -1], [0, 1], [1, -1], [1, 1], [2, 1]] as const) {
      const position: PrismState["ball"]["position"] = [0, 0, -2]; position[axis] = [6.81, 4.81, 13.81][axis]! * sign;
      const velocity: PrismState["ball"]["velocity"] = [0, 0, axis === 2 ? 9 : 2];
      if (axis !== 2) velocity[axis] = Math.sqrt(77) * sign;
      expect(checkedStep(rules, moving(rules, position, velocity)).events).toEqual([{ kind: "wall", axis }]);
    }
    expect(checkedStep(rules, moving(rules, [6.82, 0, -2], [-Math.sqrt(77), 0, 2])).events).toEqual([]);
  });

  it("distinguishes controlled paddle returns from incidental paddle-side contact", () => {
    const rules = createPrismRules(stage(), ["one"], "standard");
    expect(checkedStep(rules, moving(rules, [0.6, 0, -9.55], [0, 0, -9])).events).toEqual([{ kind: "paddle-return", slot: "one" }]);
    const side = checkedStep(rules, moving(rules, [1.09, 0, -10], [-Math.sqrt(77), 0, 2]));
    expect(side.events).toEqual([{ kind: "paddle-side", slot: "one" }]); expect(side.state.paddleHits).toEqual([0]);
    const coop = createPrismRules(stage(), ["two", "one"], "standard");
    let state = coop.initialState();
    for (let i = 0; i < 20; i++) state = coop.step(state, state.paddles.map(p => ({ slot: p.slot, x: 0, y: 0, launch: false })));
    state.phase = "playing"; state.ball.position = [0, 0, -9.55]; state.ball.velocity = [0, 0, -9];
    expect(checkedStep(coop, state).events).toEqual([{ kind: "paddle-return", slot: "one" }]);
  });

  it("emits barrier contact for fixed and moving gates without inventing target damage", () => {
    for (const movingGate of [false, true]) {
      const content = stage(); if (movingGate) content.barriers[0]!.motion = { axis: 0, travel: 1, periodTicks: 120, phaseTicks: 0 };
      const rules = createPrismRules(content, ["one"], "standard");
      const result = checkedStep(rules, moving(rules, [3, -1, 6.3], [0, 0, 9]));
      expect(result.events).toEqual([{ kind: "barrier", barrierId: "gate" }]); expect(result.state.hits).toBe(0);
    }
  });

  it("emits one drain with remaining lives, then no new loss events", () => {
    const rules = createPrismRules(stage(), ["one"], "standard");
    const state = moving(rules, [5, 0, -12.8], [0, 0, -9]);
    expect(checkedStep(rules, state).events).toEqual([{ kind: "drain", lives: 3 }]);
    state.tick = 3; state.drains = 3; state.lives = 1;
    const lost = checkedStep(rules, state);
    expect(lost.events).toEqual([{ kind: "drain", lives: 0 }]); expect(lost.state.phase).toBe("lost");
    expect(rules.stepWithEvents(lost.state, [])).toEqual({ state: lost.state, events: [] });
  });

  it("bounds repeated contacts without duplicating damage events", () => {
    const content = stage(); content.targets = [content.targets[1]!, { id: "armour", bounds: box(0, 0, 13.1), health: 2, opens: [] }]; content.barriers = [];
    const rules = createPrismRules(content, ["one"], "standard");
    const result = checkedStep(rules, moving(rules, [0, 0, 13.8], [0, 0, -9]));
    expect(result.state.contacts).toBeGreaterThan(2);
    expect(result.events.filter(e => e.kind === "target")).toHaveLength(1);
    expect(result.events.length).toBeLessThanOrEqual(result.state.contacts);
  });

  it("preserves actual initial-state completion and event order through JSON restore", () => {
    const content = stage(); content.targets = [{ id: "near", bounds: box(0, 0, 0), health: 1, opens: [] }]; content.barriers = [];
    const rules = createPrismRules(content, ["one"], "standard");
    let state = rules.initialState(); const kinds: string[] = [];
    for (let tick = 0; tick < 200 && state.phase !== "stage-complete"; tick++) {
      const commands = [{ slot: "one", x: 0, y: 0, launch: tick === 0 }];
      const result = rules.stepWithEvents(state, commands);
      expect(result.state).toEqual(rules.step(state, commands));
      expect(rules.stepWithEvents(rules.parseState(JSON.stringify(state)), commands)).toEqual(result);
      kinds.push(...result.events.map(e => e.kind)); state = result.state;
    }
    expect(state.phase).toBe("stage-complete"); expect(kinds).toEqual(["launch", "target", "complete"]);
  });
});
