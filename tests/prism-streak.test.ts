import { describe, expect, it } from "vitest";
import { applyPrismCleanStreak, createPrismCleanStreak, inspectPrismCleanStreak, parsePrismCleanStreak } from "../src/games/prism/streak.js";
import { readPrismChallenge } from "../src/games/prism/challenges.js";
import { createPrismRules, PRISM_PROFILES, type PrismProfileId } from "../src/games/prism/rules.js";
import { completePrismChallenge } from "./helpers/prism-completion.js";

// Structural policy fixtures do not establish a played trajectory.
function terminal(id: string, profile: PrismProfileId = "standard", slots = ["one"], drains = 0) {
  const stage = readPrismChallenge(id), state = createPrismRules(stage, slots, profile).initialState();
  state.phase = "stage-complete"; state.tick = 10_000;
  state.health.forEach(h => { h.remaining = 0; });
  state.hits = stage.targets.reduce((sum, t) => sum + t.health, 0);
  state.score = stage.targets.reduce((sum, t) => sum + 100 + 25 * (t.health - 1), 0);
  state.drains = drains; state.lives = PRISM_PROFILES[profile].lives - drains;
  return state;
}
const id = (n: number) => `pb-${String(n).padStart(2, "0")}`;
const cleared = (progress: unknown, attempt: number, challenge = id(attempt), profile: PrismProfileId = "standard", slots = ["one"], drains = 0) =>
  applyPrismCleanStreak(progress, { attempt, challengeId: challenge, profile, slots, outcome: "completed" }, terminal(challenge, profile, slots, drains));

describe("private consecutive clean challenge mastery", () => {
  it("starts empty, advances only distinct clears and unlocks once at five", () => {
    let progress = createPrismCleanStreak();
    expect(progress).toEqual({ type: "prismCleanStreak", version: "1.0.0", recent: [], best: 0, last: null });
    expect(inspectPrismCleanStreak(progress)).toEqual({ id: "clean-streak", objectiveKey: "arcade.games.prism-breaker.mastery.clean-streak", current: 0, target: 5, complete: false });
    for (let attempt = 1; attempt <= 7; attempt++) {
      const result = cleared(progress, attempt);
      expect(result.unlocked).toEqual(attempt === 5 ? ["clean-streak"] : []);
      expect(result.progress.recent).toEqual(Array.from({ length: Math.min(attempt, 5) }, (_, i) => id(Math.max(1, attempt - 4) + i)));
      expect(result.progress.best).toBe(Math.min(attempt, 5));
      progress = result.progress;
    }
    expect(inspectPrismCleanStreak(progress).complete).toBe(true);
  });

  it("starts a fresh streak on a repeated challenge, profile change or roster-count change", () => {
    let progress = cleared(cleared(createPrismCleanStreak(), 1).progress, 2).progress;
    progress = cleared(progress, 3, "pb-01").progress;
    expect(progress.recent).toEqual(["pb-01"]); expect(progress.best).toBe(2);
    progress = cleared(progress, 4, "pb-02", "expert").progress;
    expect(progress.recent).toEqual(["pb-02"]);
    progress = cleared(progress, 5, "pb-03", "expert", ["one", "two"]).progress;
    expect(progress.recent).toEqual(["pb-03"]);
    progress = cleared(progress, 6, "pb-04", "expert", ["one", "two"]).progress;
    expect(progress.recent).toEqual(["pb-03", "pb-04"]);
  });

  it("resets on drained clears, loss and abandonment while preserving earned best", () => {
    let progress = createPrismCleanStreak();
    for (let n = 1; n <= 5; n++) progress = cleared(progress, n).progress;
    progress = cleared(progress, 6, "pb-06", "standard", ["one"], 1).progress;
    expect(progress.recent).toEqual([]); expect(progress.best).toBe(5);
    progress = cleared(progress, 7).progress;
    const lost = createPrismRules(readPrismChallenge("pb-08"), ["one"], "standard").initialState();
    lost.phase = "lost"; lost.tick = 50; lost.drains = 4; lost.lives = 0;
    progress = applyPrismCleanStreak(progress, { attempt: 8, challengeId: "pb-08", profile: "standard", slots: ["one"], outcome: "lost" }, lost).progress;
    expect(progress.recent).toEqual([]); expect(progress.best).toBe(5);
    progress = cleared(progress, 9).progress;
    const ready = createPrismRules(readPrismChallenge("pb-10"), ["one"], "standard").initialState();
    const result = applyPrismCleanStreak(progress, { attempt: 10, challengeId: "pb-10", profile: "standard", slots: ["one"], outcome: "abandoned" }, ready);
    expect(result.progress.recent).toEqual([]); expect(result.progress.best).toBe(5); expect(result.unlocked).toEqual([]);
    const playing = createPrismRules(readPrismChallenge("pb-11"), ["one"], "standard").step(
      createPrismRules(readPrismChallenge("pb-11"), ["one"], "standard").initialState(), [{ slot: "one", x: 0, y: 0, launch: true }]);
    expect(applyPrismCleanStreak(result.progress, { attempt: 11, challengeId: "pb-11", profile: "standard", slots: ["one"], outcome: "abandoned" }, playing).progress.recent).toEqual([]);
  });

  it("makes exact last receipts idempotent after restore and rejects old, gapped and conflicting receipts", () => {
    const initial = createPrismCleanStreak(), first = cleared(initial, 1), second = cleared(first.progress, 2);
    expect(cleared(JSON.stringify(second.progress), 2)).toEqual({ progress: second.progress, unlocked: [] });
    const reordered = { ...second.progress, last: Object.fromEntries(Object.entries(second.progress.last!).reverse()) };
    expect(cleared(JSON.stringify(reordered), 2)).toEqual({ progress: second.progress, unlocked: [] });
    for (const attempt of [0, 1, 4, -1, 0.5, Infinity, 0x80000000]) expect(() => cleared(second.progress, attempt, "pb-02")).toThrow();
    expect(() => cleared(second.progress, 2, "pb-03")).toThrow();
    expect(() => cleared(second.progress, 2, "pb-02", "expert")).toThrow();
    expect(() => cleared(second.progress, 2, "pb-02", "standard", ["one"], 1)).toThrow();
    expect(initial.recent).toEqual([]); expect(first.progress.recent).toEqual(["pb-01"]);
  });

  it("binds ended attempts to strict stage, profile, roster and actual rule phase", () => {
    const progress = createPrismCleanStreak(), attempt = { attempt: 1, challengeId: "pb-01", profile: "standard" as const, slots: ["one"], outcome: "completed" as const };
    const ready = createPrismRules(readPrismChallenge("pb-01"), ["one"], "standard").initialState();
    for (const value of [ready, null, { ...terminal("pb-01"), score: 1 }, terminal("pb-02"), terminal("pb-01", "expert"), terminal("pb-01", "standard", ["two"])])
      expect(() => applyPrismCleanStreak(progress, attempt, value)).toThrow();
    for (const value of [null, { ...attempt, extra: true }, { ...attempt, outcome: "lost" }, { ...attempt, outcome: "abandoned" }, { ...attempt, outcome: "unknown" }, { ...attempt, challengeId: "pe-round-1-1" }])
      expect(() => applyPrismCleanStreak(progress, value as any, terminal("pb-01"))).toThrow();
  });

  it("rejects malformed bounded history and returns detached data", () => {
    const empty = createPrismCleanStreak(), good = cleared(cleared(empty, 1).progress, 2).progress;
    for (const value of [null, {}, [], { ...empty, version: "2.0.0" }, { ...empty, extra: true }, { ...empty, best: 1 },
      { ...good, recent: ["pb-01", "pb-01"] }, { ...good, recent: ["pb-01"] }, { ...good, recent: ["pb-00"] },
      { ...good, recent: Array(6).fill("pb-02") }, { ...good, best: 0 }, { ...good, best: 6 }, { ...good, best: 3 },
      { ...good, last: { ...good.last, attempt: 1 } }, { ...good, last: { ...good.last, outcome: "lost" } },
      { ...good, last: { ...good.last, drains: 1 } }, { ...good, last: { ...good.last, players: 3 } },
      { ...good, recent: [] }, { ...good, last: { ...good.last, tick: 0 } },
      { ...good, recent: [], last: { ...good.last, outcome: "lost", tick: 0, drains: 4 } }, " ".repeat(4097)])
      expect(() => parsePrismCleanStreak(value)).toThrow();
    const parsed = parsePrismCleanStreak(JSON.stringify(good));
    expect(parsed).toEqual(good); parsed.recent.push("pb-03"); parsed.last!.challengeId = "pb-03";
    expect(good.recent).toEqual(["pb-01", "pb-02"]); expect(good.last!.challengeId).toBe("pb-02");
    const goal = inspectPrismCleanStreak(good); goal.current = 100;
    expect(inspectPrismCleanStreak(good).current).toBe(2);
  });

  it("accepts actual completion and its restored repeat without changing the rule trajectory", () => {
    const actual = completePrismChallenge(readPrismChallenge("pb-01"), "standard", ["one"]);
    expect(actual.final.phase).toBe("stage-complete"); expect(actual.final.drains).toBe(0);
    const attempt = { attempt: 1, challengeId: "pb-01", profile: "standard" as const, slots: ["one"], outcome: "completed" as const };
    const result = applyPrismCleanStreak(createPrismCleanStreak(), attempt, actual.final);
    expect(result.progress.best).toBe(1);
    expect(applyPrismCleanStreak(JSON.stringify(result.progress), attempt, JSON.stringify(actual.final))).toEqual({ progress: result.progress, unlocked: [] });
  }, 120_000);
});
