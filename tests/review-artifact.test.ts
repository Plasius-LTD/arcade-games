import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
// @ts-expect-error Contributor build tooling is JavaScript.
import { buildReviewArtifact, createReviewFiles, main } from "../scripts/build-review-artifact.mjs";
import { readPrismRecoveryIdentity } from "../src/games/prism/review.js";

const identity = { sourceCommit: "a".repeat(40), runId: "123", runAttempt: "1" };
const fixture = readFileSync("tests/fixtures/prism-play.html", "utf8");
const digest = (value: Uint8Array) => createHash("sha256").update(value).digest("hex");

it("builds the real game using released Plasius modules, with bounded self-contained files and exact identity", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arcade-review-"));
  try {
    const manifest = await buildReviewArtifact({ ...identity, outDir: dir });
    expect(manifest).toMatchObject({ schemaVersion: 1, kind: "arcade-review", gameId: "prism-breaker",
      sourceCommit: identity.sourceCommit, runId: "123", runAttempt: "1", workflow: ".github/workflows/cd.yml",
      repository: "Plasius-LTD/arcade-games", packageName: "@plasius/arcade-games" });
    expect(readdirSync(dir).sort()).toEqual(["NOTICE.txt", "game.css", "game.js", "index.html", "manifest.json"]);
    expect(manifest.files.map((file: { path: string }) => file.path).sort()).toEqual(["NOTICE.txt", "game.css", "game.js", "index.html"]);
    let total = 0;
    for (const file of manifest.files) {
      const bytes = readFileSync(join(dir, file.path)); total += bytes.length;
      expect(file).toMatchObject({ bytes: bytes.length, sha256: digest(bytes) });
    }
    expect(total).toBeLessThanOrEqual(8 * 1024 * 1024);
    const html = readFileSync(join(dir, "index.html"), "utf8");
    expect(html).toContain('data-arcade-review="1" data-review-scope="__ARCADE_REVIEW_SCOPE__"');
    expect(html).toContain('<script type="module" src="./game.js"></script>');
    expect(html).toContain('<link rel="stylesheet" href="./game.css">');
    expect(html).toContain("3D Paddle — Review");
    expect(html).not.toContain("Prism Breaker");
    expect(html).not.toMatch(/<style>|from ['"]|sourceMappingURL/);
    expect(readFileSync(join(dir, "game.js"), "utf8")).not.toMatch(/sourceMappingURL|from ['"]@plasius|from ['"]\/src\//);
    const notices = readFileSync(join(dir, "NOTICE.txt"), "utf8");
    expect(notices).toContain("@plasius/arcade-games");
    expect(notices).toContain("@plasius/game-runtime@0.3.0");
    expect(notices).toContain("Apache License");
    expect(JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"))).toEqual(manifest);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("rejects malformed identity, unexpected scripts/styles, unsafe or external output, and oversized files", async () => {
  for (const invalid of [{ sourceCommit: "main" }, { runId: "0" }, { runAttempt: "../1" }]) {
    await expect(createReviewFiles({ ...identity, ...invalid })).rejects.toThrow("Invalid review identity");
  }
  for (const html of ["", fixture.replace('<script type="module">', '<script>'), fixture + '<script src="https://example.test/unreviewed.js"></script>', fixture.replace("<style>", "<style media=\"print\">"), fixture.replace('<html lang="en">', '<html>')]) {
    await expect(createReviewFiles(identity, { html })).rejects.toThrow("Unexpected review fixture");
  }
  const output = (path = "/tmp/game.js", contents = Buffer.from("export {};"), imports: unknown[] = []) => ({
    outputFiles: [{ path, contents }], metafile: { inputs: {}, outputs: { [path]: { imports } } },
  });
  for (const result of [output("/tmp/evil.js"), { ...output(), outputFiles: [] },
    { ...output(), outputFiles: [...output().outputFiles, ...output().outputFiles] },
    output(undefined, undefined, [{ path: "remote", external: true }]), output(undefined, Buffer.alloc(8 * 1024 * 1024)),
    { ...output(), metafile: { inputs: {}, outputs: {} } }]) {
    await expect(createReviewFiles(identity, { compile: async () => result })).rejects.toThrow(/Unexpected review output|Review artifact too large/);
  }
});

it("writes only into an empty dedicated directory and validates CLI arguments without exposing build credentials", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arcade-review-existing-"));
  try {
    writeFileSync(join(dir, "keep.txt"), "keep");
    await expect(buildReviewArtifact({ ...identity, outDir: dir })).rejects.toThrow("Review output must be empty");
    expect(readFileSync(join(dir, "keep.txt"), "utf8")).toBe("keep");
    for (const outDir of [".", "..", "/", "dist", "src/review", "node_modules/review"]) {
      await expect(buildReviewArtifact({ ...identity, outDir })).rejects.toThrow("Unsafe review output");
    }
    const build = vi.fn();
    await main([], { GITHUB_SHA: identity.sourceCommit, GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: "1" }, build);
    expect(build).toHaveBeenCalledWith({ ...identity, outDir: "output/review" });
    await expect(main(["--publish"], {}, build)).rejects.toThrow("Unsupported review arguments");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("isolates hosted recovery per opaque account and never silently falls back to development storage", () => {
  expect(readPrismRecoveryIdentity()).toEqual({ databaseName: "plasius-prism-development-v1", scope: "private-prism-playtest-v1" });
  const first = readPrismRecoveryIdentity({ arcadeReview: "1", reviewScope: "a".repeat(64) });
  const second = readPrismRecoveryIdentity({ arcadeReview: "1", reviewScope: "b".repeat(64) });
  expect(first.databaseName).toBe("plasius-prism-review-v1");
  expect(first.scope).not.toEqual(second.scope);
  for (const dataset of [{ arcadeReview: "1" }, { arcadeReview: "yes" }, { reviewScope: "a".repeat(64) },
    { arcadeReview: "1", reviewScope: "__ARCADE_REVIEW_SCOPE__" }, { arcadeReview: "1", reviewScope: "../x" }, { arcadeReview: "1", reviewScope: "a".repeat(65) }]) {
    expect(() => readPrismRecoveryIdentity(dataset)).toThrow("Review context unavailable");
  }
});

it("delivers review only after approved validation on the existing main/CD pack path, using production and read-only permissions", () => {
  const cd = readFileSync(".github/workflows/cd.yml", "utf8");
  const job = cd.match(/\n {2}review_artifact:[\s\S]*?(?=\n {2}[a-z_]+:|$)/)?.[0] ?? "";
  expect(job).toContain("if: inputs.phase == 'pack'");
  expect(job).toContain("needs: validate_and_pack");
  expect(job).toContain("environment: production");
  expect(job).toContain("contents: read");
  expect(job).not.toMatch(/write|secrets\.|npm publish|NODE_AUTH_TOKEN/);
  expect(job).toContain("npm run build:review");
  expect(job).toContain("actions/upload-artifact@v7");
  expect(job).toContain("if-no-files-found: error");
});
