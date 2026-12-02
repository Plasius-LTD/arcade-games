import { GENERATED_GAME_CUE_IDS } from "@plasius/game-audio-web";
import { describe, expect, it } from "vitest";
import { projectPrismFeedback } from "../src/games/prism/feedback.js";
import { createPrismRules, type PrismRuleEvent, type PrismStage } from "../src/games/prism/rules.js";

const key = (name: string) => `arcade.games.prism-breaker.feedback.${name}`;

describe("bounded visual and published sound feedback", () => {
  it("projects actual launch, target and completion events without a new simulation or audio engine", () => {
    const stage: PrismStage = { type: "prismStage", version: "1.0.0", id: "feedback-room", targets: [
      { id: "near", bounds: { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] }, health: 1, opens: [] },
    ], barriers: [], fields: [] };
    const rules = createPrismRules(stage, ["one"], "standard");
    let state = rules.initialState();
    expect(projectPrismFeedback([])).toEqual({ cue: null, messages: [] });
    for (let tick = 0; tick < 200 && state.phase !== "stage-complete"; tick++) {
      const result = rules.stepWithEvents(state, [{ slot: "one", x: 0, y: 0, launch: tick === 0 }]);
      const snapshot = structuredClone(result), feedback = projectPrismFeedback(result.events);
      expect(result).toEqual(snapshot);
      if (tick === 0) expect(feedback).toEqual({ cue: "bounce", messages: [{ key: key("launched"), values: {}, announce: "off" }] });
      if (result.state.phase === "stage-complete") {
        expect(feedback.cue).toBe("level-clear");
        expect(feedback.messages).toContainEqual({ key: key("complete"), values: {}, announce: "polite" });
        expect(feedback.messages).toContainEqual({ key: key("targets-cleared"), values: { count: 1 }, announce: "off" });
      }
      state = result.state;
    }
    expect(state.phase).toBe("stage-complete");
    expect(projectPrismFeedback(rules.stepWithEvents(state, []).events)).toEqual({ cue: null, messages: [] });
  });

  it("provides a visual equivalent for every contact cue without flooding polite announcements", () => {
    const cases: [PrismRuleEvent, string, string][] = [
      [{ kind: "wall", axis: 0 }, "bounce", "contacts"],
      [{ kind: "wall", axis: 2 }, "bounce", "contacts"],
      [{ kind: "barrier", barrierId: "private-gate" }, "bounce", "contacts"],
      [{ kind: "paddle-side", slot: "private-slot" }, "bounce", "contacts"],
      [{ kind: "paddle-return", slot: "private-slot" }, "bounce", "returns"],
      [{ kind: "target", targetId: "private-armour", remainingHealth: 1, opened: [] }, "brick", "targets-damaged"],
    ];
    for (const [event, cue, suffix] of cases) {
      const result = projectPrismFeedback([event]);
      expect(result).toEqual({ cue, messages: [{ key: key(suffix), values: { count: 1 }, announce: "off" }] });
      expect(GENERATED_GAME_CUE_IDS).toContain(result.cue);
    }
  });

  it("aggregates targets, unique relay openings and contacts into at most six messages", () => {
    const events: PrismRuleEvent[] = [
      { kind: "launch" }, { kind: "complete" }, { kind: "drain", lives: 2 },
      { kind: "target", targetId: "secret-a", remainingHealth: 1, opened: [] },
      { kind: "target", targetId: "secret-b", remainingHealth: 0, opened: ["secret-door", "secret-other"] },
      { kind: "target", targetId: "secret-c", remainingHealth: 0, opened: ["secret-door"] },
      { kind: "paddle-return", slot: "secret-slot" }, { kind: "paddle-return", slot: "secret-other-slot" },
      { kind: "wall", axis: 1 }, { kind: "barrier", barrierId: "secret-barrier" },
    ];
    const before = structuredClone(events), result = projectPrismFeedback(events);
    expect(events).toEqual(before);
    expect(result).toEqual({ cue: "level-clear", messages: [
      { key: key("complete"), values: {}, announce: "polite" },
      { key: key("targets-damaged"), values: { count: 1 }, announce: "off" },
      { key: key("targets-cleared"), values: { count: 2 }, announce: "off" },
      { key: key("relays-opened"), values: { count: 2 }, announce: "polite" },
      { key: key("returns"), values: { count: 2 }, announce: "off" },
      { key: key("contacts"), values: { count: 2 }, announce: "off" },
    ] });
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(projectPrismFeedback([...events].reverse())).toEqual(result);
    result.messages[1]!.values.count = 999;
    expect(projectPrismFeedback(events).messages[1]!.values.count).toBe(1);
  });

  it("prioritizes life loss over damage and distinguishes the final life", () => {
    for (const lives of [0, 2]) {
      const result = projectPrismFeedback([
        { kind: "target", targetId: "armour", remainingHealth: 1, opened: [] }, { kind: "drain", lives },
      ]);
      expect(result.cue).toBe("life-loss");
      expect(result.messages[0]).toEqual({ key: key(lives ? "life-lost" : "run-ended"), values: { remaining: lives }, announce: "polite" });
    }
  });

  it("prioritizes damage over bounce and returns owned values from frozen rule facts", () => {
    const events = Object.freeze([{ kind: "wall", axis: 0 }, { kind: "target", targetId: "near", remainingHealth: 0, opened: [] }] as PrismRuleEvent[]);
    events.forEach(Object.freeze);
    const result = projectPrismFeedback(events);
    expect(result.cue).toBe("brick");
    result.messages.length = 0;
    expect(projectPrismFeedback(events).messages).toHaveLength(2);
  });

  it("rejects work exceeding the core event budget", () => {
    expect(() => projectPrismFeedback(Array.from({ length: 11 }, () => ({ kind: "launch" })))).toThrow("invalid-prism-feedback-budget");
  });
});
