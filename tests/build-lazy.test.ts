import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { GAME_IDS } from "../src/identities.js";

it("keeps each real built ESM/CJS game import external to the root payload", () => {
  const output = mkdtempSync(join(tmpdir(), "arcade-root-build-"));
  try {
    execFileSync(process.execPath, ["scripts/build-package.mjs", "--entry", "index", "--out-dir", output], { stdio: "pipe" });
    for (const extension of ["js", "cjs"]) {
      const bundle = readFileSync(join(output, `index.${extension}`), "utf8");
      expect(bundle.includes("// src/games/")).toBe(false);
      for (const id of GAME_IDS) expect(bundle).toContain(`import("./games/${id}.js")`);
      expect(bundle).not.toContain("function plannedManifest");
      expect(bundle).not.toContain("createPrismRules");
      expect(bundle).not.toContain("createPrismInputMapper"); expect(bundle).not.toContain("prismControlSample");
      expect(bundle).not.toContain("createPrismSessionRules"); expect(bundle).not.toContain("prismSessionState");
      expect(bundle).not.toContain("createPrismAuthorityResults"); expect(bundle).not.toContain("prism-campaign-01-points-v1");
      expect(bundle).not.toContain("game-runtime"); expect(bundle).not.toContain("game-multiplayer");
      expect(bundle).not.toContain("stepWithEvents");
      expect(bundle).not.toContain("projectPrismFeedback");
      expect(bundle).not.toContain("game-audio-web");
      expect(bundle).not.toContain("createPrismBankRules");
      expect(bundle).not.toContain("prismBankTrace");
      expect(bundle).not.toContain("readPrismChallenge");
      expect(bundle).not.toContain("vaults-door");
      expect(bundle).not.toContain("gpu-physics");
      expect(bundle).not.toContain("createPrismPresentation");
      expect(bundle).not.toContain("readPrismTutorial");
      expect(bundle).not.toContain("generatePrismEndlessRoom");
      expect(bundle).not.toContain("prismEndlessRecipe");
      expect(bundle).not.toContain("applyPrismChallengeMastery");
      expect(bundle).not.toContain("prismMasteryProgress");
      expect(bundle).not.toContain("applyPrismCleanStreak");
      expect(bundle).not.toContain("prismCleanStreak");
      expect(bundle).not.toContain("launch-return");
      expect(bundle).not.toContain("gpu-shared");
      expect(bundle).not.toContain("gpu-renderer");
    }
  } finally { rmSync(output, { recursive: true, force: true }); }
}, 30_000);

it("keeps unqualified private game rules out of the actual Prism Breaker bundles", () => {
  const output = mkdtempSync(join(tmpdir(), "prism-private-build-"));
  try {
    execFileSync(process.execPath, ["scripts/build-package.mjs", "--entry", "games/prism-breaker", "--out-dir", output], { stdio: "pipe" });
    for (const extension of ["js", "cjs", "d.ts", "d.cts"]) {
      const bundle = readFileSync(join(output, `games/prism-breaker.${extension}`), "utf8");
      expect(bundle).not.toContain("createPrismRules"); expect(bundle).not.toContain("gpu-physics");
      expect(bundle).not.toContain("createPrismInputMapper"); expect(bundle).not.toContain("prismControlSample");
      expect(bundle).not.toContain("createPrismSessionRules"); expect(bundle).not.toContain("prismSessionState");
      expect(bundle).not.toContain("createPrismAuthorityResults"); expect(bundle).not.toContain("prism-campaign-01-points-v1");
      expect(bundle).not.toContain("game-runtime"); expect(bundle).not.toContain("game-multiplayer");
      expect(bundle).not.toContain("stepWithEvents");
      expect(bundle).not.toContain("projectPrismFeedback");
      expect(bundle).not.toContain("game-audio-web"); expect(bundle).not.toContain("createPrismBankRules"); expect(bundle).not.toContain("prismBankTrace");
      expect(bundle).not.toContain("readPrismChallenge"); expect(bundle).not.toContain("vaults-door");
      expect(bundle).not.toContain("createPrismPresentation"); expect(bundle).not.toContain("gpu-shared"); expect(bundle).not.toContain("gpu-renderer");
      expect(bundle).not.toContain("readPrismTutorial"); expect(bundle).not.toContain("launch-return");
      expect(bundle).not.toContain("generatePrismEndlessRoom"); expect(bundle).not.toContain("prismEndlessRecipe");
      expect(bundle).not.toContain("applyPrismChallengeMastery"); expect(bundle).not.toContain("prismMasteryProgress");
      expect(bundle).not.toContain("applyPrismCleanStreak"); expect(bundle).not.toContain("prismCleanStreak");
      expect(bundle).toContain("manifest");
    }
  } finally { rmSync(output, { recursive: true, force: true }); }
}, 30_000);
