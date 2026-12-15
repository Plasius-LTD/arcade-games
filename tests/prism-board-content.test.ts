import { describe, expect, it } from "vitest";
import { listPrismBoardChallenges, readPrismBoardChallenge, readPrismBoardLesson, readPrismBoardEndless, readPrismBoardTitle } from "../src/games/prism/board.js";
import { parsePrismStage } from "../src/games/prism/rules.js";
import { completePrismChallenge } from "./helpers/prism-completion.js";

describe("authored readable boards", () => {
  it("has thirty distinct, detached formations with a clear return area", () => {
    const ids = listPrismBoardChallenges(); expect(ids).toHaveLength(30); expect(new Set(ids).size).toBe(30);
    const formations = new Set<string>();
    for (const id of ids) {
      const stage = readPrismBoardChallenge(id); expect(stage.layout).toBe("board");
      expect(parsePrismStage(stage)).toEqual(stage); expect(stage.targets.length).toBeGreaterThanOrEqual(12);
      expect(stage.targets.every(t => t.bounds.min[2] >= 1)).toBe(true);
      formations.add(JSON.stringify({ targets: stage.targets, barriers: stage.barriers, fields: stage.fields }));
      expect(readPrismBoardTitle(stage.id).length).toBeGreaterThan(3);
      stage.targets[0]!.health = 0; expect(readPrismBoardChallenge(id).targets[0]!.health).toBeGreaterThan(0);
    }
    expect(formations.size).toBe(30);
    ids.pop(); expect(listPrismBoardChallenges()).toHaveLength(30);
    expect(() => readPrismBoardChallenge("not-a-board")).toThrow();
    expect(() => readPrismBoardTitle("not-a-board")).toThrow();
  });

  it("teaches six independent lessons and rejects out-of-range selections", () => {
    const lessons = Array.from({ length: 6 }, (_, index) => readPrismBoardLesson(index));
    expect(new Set(lessons.map(l => l.stage.id)).size).toBe(6);
    for (const lesson of lessons) {
      expect(parsePrismStage(lesson.stage)).toEqual(lesson.stage);
      expect(lesson.instruction.length).toBeGreaterThan(20);
      expect(readPrismBoardTitle(lesson.stage.id)).toBe(lesson.title);
    }
    expect(lessons[3]!.stage.targets.some(t => t.health === 2)).toBe(true);
    expect(lessons[4]!.stage.targets.some(t => t.opens.length > 0)).toBe(true);
    expect(lessons[5]!.stage.barriers.some(b => b.motion)).toBe(true);
    for (const invalid of [-1, 6, 0.5, NaN]) expect(() => readPrismBoardLesson(invalid)).toThrow();
  });

  it("reconstructs every finite endless recipe with 24 visible targets and predictable tier scores", () => {
    const identities = new Set<string>();
    for (let round = 0; round < 24; round++) for (let choice = 0; choice < 8; choice++) {
      const recipe = { type: "prismEndlessRecipe", version: "1.0.0", round, choice };
      const room = readPrismBoardEndless(recipe);
      expect(parsePrismStage(room.stage)).toEqual(room.stage); expect(room.stage.layout).toBe("board");
      expect(room.stage.targets).toHaveLength(24);
      expect(room.stage.targets.filter(t => t.health === 2)).toHaveLength(room.tier * 6);
      expect(readPrismBoardEndless(recipe)).toEqual(room);
      expect(readPrismBoardTitle(room.stage.id)).toMatch(/Endless/);
      identities.add(room.key);
    }
    expect(identities.size).toBe(96);
    expect(() => readPrismBoardEndless({ round: -1 })).toThrow();
  });

  it.each(["accessible", "standard", "expert"] as const)("can clear the first formation with real one-axis %s returns", profile => {
    const result = completePrismChallenge(readPrismBoardChallenge("pbc-01"), profile, ["p1"], 100);
    expect(result.final.phase).toBe("stage-complete");
    expect(result.final.ball.position[1]).toBe(0);
    expect(result.final.health.every(h => h.remaining === 0)).toBe(true);
  }, 120_000);
});

it("builds a closely mortared wall with staggered courses and shallow matching collision bounds", () => {
  const stage = readPrismBoardChallenge("pbc-01");
  const first = stage.targets.find(t => t.id === "brick-0-0")!.bounds;
  const beside = stage.targets.find(t => t.id === "brick-0-1")!.bounds;
  const above = stage.targets.find(t => t.id === "brick-1-0")!.bounds;
  expect(first.max[0] - first.min[0]).toBeCloseTo(1.72);
  expect(first.max[2] - first.min[2]).toBeCloseTo(1.02);
  // Collision slab encloses the planar ball; the mesh has shallow relief.
  expect(first.min[1]).toBeLessThan(0); expect(first.max[1]).toBeGreaterThan(0);
  expect(beside.min[0] - first.max[0]).toBeCloseTo(0.03);
  expect(above.min[2] - first.max[2]).toBeCloseTo(0.03);
  expect(above.min[0] - first.min[0]).toBeCloseTo(0.875);
  const stages = [...listPrismBoardChallenges().map(readPrismBoardChallenge),
    ...Array.from({ length: 6 }, (_, i) => readPrismBoardLesson(i).stage),
    ...Array.from({ length: 24 }, (_, round) => Array.from({ length: 8 }, (_, choice) =>
      readPrismBoardEndless({ type: "prismEndlessRecipe", version: "1.0.0", round, choice }).stage)).flat()];
  for (const wall of stages) for (const target of wall.targets) {
    expect(target.bounds.min[0]).toBeGreaterThan(-7);
    expect(target.bounds.max[0]).toBeLessThan(7);
    for (const other of wall.targets) if (target !== other) {
      expect(target.bounds.max[0] <= other.bounds.min[0] || other.bounds.max[0] <= target.bounds.min[0]
        || target.bounds.max[2] <= other.bounds.min[2] || other.bounds.max[2] <= target.bounds.min[2]).toBe(true);
    }
  }
});
