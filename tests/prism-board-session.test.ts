import { createGameRuntime, type GameInput } from "@plasius/game-runtime";
import { expect, it } from "vitest";
import { createPrismSessionRules } from "../src/games/prism/session.js";
import { readPrismRecoveryIdentity } from "../src/games/prism/review.js";
import { completePrismChallenge } from "./helpers/prism-completion.js";

it.each(["campaign", "tutorial", "endless"] as const)("runs the new %s board through the released runtime with isolated version identity", mode => {
  const rules = createPrismSessionRules({ mode, profile: "standard", slots: ["p1"], layout: "board" });
  expect(rules.rulesVersion).toBe("2.0.0"); expect(rules.contentVersion).toBe("2.1.0");
  const runtime = createGameRuntime(rules, { seed: 17, players: ["p1"] });
  for (let tick = 1; tick <= 100; tick++) {
    const input: GameInput = { type: "gameInput", version: "1.0.0", playerId: "p1", sequence: tick, tick,
      axes: { x: Math.sin(tick / 30), y: 1, z: 0 }, buttons: tick === 2 ? 1 : 0 };
    expect(runtime.enqueue(input)).toBe("accepted"); runtime.advance(1000 / 60);
  }
  const snapshot = runtime.snapshot();
  expect(snapshot.state.layout).toBe("board");
  expect(rules.readBoard(snapshot.state)!.stage.layout).toBe("board");
  expect(snapshot.state.core!.paddles[0]!.y).toBe(0); expect(snapshot.state.core!.ball.position[1]).toBe(0);
  const saved = runtime.checkpoint(), restored = createGameRuntime(rules, { seed: 99, players: ["p1"] });
  expect(() => restored.restore({ ...saved, contentVersion: "2.0.0" })).toThrow();
  restored.restore(saved); expect(restored.snapshot().state).toEqual(snapshot.state);
  const legacy = createGameRuntime(createPrismSessionRules({ mode, profile: "standard", slots: ["p1"] }), { seed: 17, players: ["p1"] });
  expect(() => legacy.restore(saved)).toThrow();
  expect(() => rules.parseState({ ...snapshot.state, layout: undefined })).toThrow();
  runtime.dispose(); restored.dispose(); legacy.dispose();
});

it("keeps prior preview save storage separate from the new board's manual checkpoints", () => {
  const host = { arcadeReview: "1", reviewScope: "a".repeat(64) };
  const previous = readPrismRecoveryIdentity(host), board = readPrismRecoveryIdentity(host, "board");
  expect(board.databaseName).not.toBe(previous.databaseName); expect(board.scope).not.toBe(previous.scope);
  expect(readPrismRecoveryIdentity({}, "board").databaseName).not.toBe(readPrismRecoveryIdentity().databaseName);
  expect(() => readPrismRecoveryIdentity({ arcadeReview: "1" }, "board")).toThrow();
});

it("preserves the actual board trajectory and feedback through the released session runtime", () => {
  const rules = createPrismSessionRules({ mode: "tutorial", profile: "standard", slots: ["p1"], layout: "board" });
  const runtime = createGameRuntime(rules, { seed: 17, players: ["p1"] });
  const stage = rules.readBoard(runtime.snapshot().state)!.stage;
  const result = completePrismChallenge(stage, "standard", ["p1"], -1, (_before, commands, after) => {
    const tick = runtime.snapshot().tick + 1, command = commands[0]!;
    expect(runtime.enqueue({ type: "gameInput", version: "1.0.0", tick, sequence: tick, playerId: "p1",
      axes: { x: command.x, y: command.y, z: 0 }, buttons: command.launch ? 1 : 0 })).toBe("accepted");
    runtime.advance(1000 / 60);
    expect(runtime.snapshot().state.core).toEqual(after);
  });
  expect(result.final.phase).toBe("stage-complete");
  expect(rules.inspect(runtime.snapshot().state)).toMatchObject({ phase: "complete", clears: 1, score: 300 });
  expect(runtime.snapshot().state.feedback.cue).toBe("level-clear");
  runtime.dispose();
}, 120_000);

it.each(["campaign", "tutorial", "endless"] as const)("keeps %s progression, scores and restore coherent across the new content", mode => {
  const rules = createPrismSessionRules({ mode, profile: "standard", slots: ["p1"], layout: "board" });
  const runtime = createGameRuntime(rules, { seed: 17, players: ["p1"] });
  const press = (buttons: number) => {
    const tick = runtime.snapshot().tick + 1;
    runtime.enqueue({ type: "gameInput", version: "1.0.0", tick, sequence: tick, playerId: "p1", axes: { x: 0, y: 0, z: 0 }, buttons });
    runtime.advance(1000 / 60);
  };
  press(0);
  const count = mode === "campaign" ? 30 : mode === "tutorial" ? 6 : 26;
  let score = 0;
  for (let index = 0; index < count; index++) {
    const state = runtime.snapshot().state, stage = rules.readBoard(state)!.stage;
    expect(state.index).toBe(index);
    // Terminal fixtures isolate transition accounting; the completion matrix uses real inputs.
    state.core!.tick = 200; state.core!.phase = "stage-complete"; state.core!.ball.velocity = [0, 0, 0];
    state.core!.health.forEach(h => { h.remaining = 0; });
    state.core!.hits = stage.targets.reduce((sum, t) => sum + t.health, 0);
    state.core!.score = stage.targets.reduce((sum, t) => sum + 100 + 25 * (t.health - 1), 0);
    state.trace!.tick = 200; state.trace!.armed = false; state.trace!.banked = false;
    const checkpoint = runtime.checkpoint(); checkpoint.stateJson = JSON.stringify(state); runtime.restore(checkpoint);
    score += state.core!.score;
    expect(rules.inspect(runtime.snapshot().state)).toMatchObject({ score, clears: index + 1 });
    const restored = createGameRuntime(rules, { seed: 99, players: ["p1"] }); restored.restore(runtime.checkpoint());
    expect(restored.snapshot().state).toEqual(runtime.snapshot().state); restored.dispose();
    press(0); press(2);
  }
  expect(rules.inspect(runtime.snapshot().state).phase).toBe(mode === "endless" ? "ready" : "finished");
  runtime.dispose();
});
