import { expect, it } from "vitest";
import { listPrismBoardChallenges, readPrismBoardChallenge, readPrismBoardEndless, readPrismBoardLesson } from "../src/games/prism/board.js";
import { completePrismChallenge } from "./helpers/prism-completion.js";

// These real-input trajectories establish reachable content, not human duration or usability.
it.each(listPrismBoardChallenges())("clears %s using ordinary one-axis returns", id => {
  for (const profile of ["accessible", "standard", "expert"] as const) {
    const result = completePrismChallenge(readPrismBoardChallenge(id), profile, ["p1"], 120);
    expect(result.final.phase, `${id}/${profile}, ticks=${result.ticks}, remaining=${result.final.health.filter(h => h.remaining).length}`).toBe("stage-complete");
  }
}, 120_000);

it.each([0, 1, 2, 3, 4, 5])("clears teaching board %s in each profile", index => {
  for (const profile of ["accessible", "standard", "expert"] as const) {
    expect(completePrismChallenge(readPrismBoardLesson(index).stage, profile, ["p1"]).final.phase, profile).toBe("stage-complete");
  }
}, 120_000);

it.each(Array.from({ length: 12 }, (_, index) => Math.floor(index / 4) * 8 + index % 4))("clears each bounded endless choice in round %s", round => {
  for (let choice = 0; choice < 8; choice++) {
    const { stage } = readPrismBoardEndless({ type: "prismEndlessRecipe", version: "1.0.0", round, choice });
    const result = completePrismChallenge(stage, "standard", ["p1"], 120);
    expect(result.final.phase, `${round}/${choice}, ticks=${result.ticks}, remaining=${result.final.health.filter(h => h.remaining).length}`).toBe("stage-complete");
  }
}, 120_000);
