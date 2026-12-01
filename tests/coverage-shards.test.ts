import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { assembleShards, sealShard, verifyTestInventory, main, SHARD_COUNT } from "../scripts/verify-coverage-shards.mjs";

const identity = { source: "a".repeat(40), runId: "123", attempt: "2" };
const roots: string[] = [];
const temporary = () => { const root = mkdtempSync(join(tmpdir(), "arcade-ci-evidence-")); roots.push(root); return root; };
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
function evidence() {
  const root = temporary(), incoming = join(root, "incoming"), output = join(root, "merged"); mkdirSync(incoming);
  for (let index = 1; index <= SHARD_COUNT; index++) {
    const directory = join(incoming, `arcade-shard-${index}-${identity.attempt}`); mkdirSync(directory);
    writeFileSync(join(directory, "report.json"), JSON.stringify({ nativeBlob: index })); sealShard(directory, identity, index);
  }
  return { root, incoming, output, first: join(incoming, `arcade-shard-1-${identity.attempt}`) };
}
const receipt = (directory: string) => JSON.parse(readFileSync(join(directory, "receipt.json"), "utf8"));
const patchReceipt = (directory: string, patch: object) => writeFileSync(join(directory, "receipt.json"), JSON.stringify({ ...receipt(directory), ...patch }));

describe("complete source-bound CI coverage evidence", () => {
  it("assembles exactly four digest-verified reports for the same source/run/attempt", () => {
    const e = evidence(); expect(SHARD_COUNT).toBe(4);
    expect(assembleShards(e.incoming, e.output, identity)).toBe(4);
    expect(readdirSync(e.output).sort()).toEqual(["shard-1.json", "shard-2.json", "shard-3.json", "shard-4.json"]);
    expect(readFileSync(join(e.output, "shard-1.json"), "utf8")).toBe('{"nativeBlob":1}');
    expect(() => assembleShards(e.incoming, e.output, identity)).toThrow();
  });

  it.each([
    { source: "b".repeat(40) }, { runId: "124" }, { attempt: "1" }, { index: 2 }, { count: 3 },
    { reportSha256: "f".repeat(64) }, { version: "2.0.0" }, { type: "foreign" }, { extra: true },
  ])("rejects stale, misplaced, tampered or malformed receipts %j", patch => {
    const e = evidence(); patchReceipt(e.first, patch);
    expect(() => assembleShards(e.incoming, e.output, identity)).toThrow("invalid-coverage-evidence");
  });

  it("rejects missing, extra and renamed shards before producing merge input", () => {
    for (const operation of ["missing", "extra", "file"] as const) {
      const e = evidence();
      if (operation === "missing") rmSync(e.first, { recursive: true });
      else if (operation === "extra") mkdirSync(join(e.incoming, "arcade-shard-5-2"));
      else { rmSync(e.first, { recursive: true }); writeFileSync(e.first, "not a directory"); }
      expect(() => assembleShards(e.incoming, e.output, identity)).toThrow("invalid-coverage-evidence");
    }
  });

  it("rejects changed, missing, oversized, extra-file and symlinked report material", () => {
    for (const operation of ["changed", "missing", "oversized", "extra", "symlink", "receipt"] as const) {
      const e = evidence(), path = join(e.first, "report.json");
      if (operation === "changed") writeFileSync(path, "changed");
      else if (operation === "missing") rmSync(path);
      else if (operation === "oversized") writeFileSync(path, Buffer.alloc(32 * 1024 * 1024 + 1));
      else if (operation === "extra") writeFileSync(join(e.first, "unreviewed.json"), "{}");
      else if (operation === "receipt") writeFileSync(join(e.first, "receipt.json"), "not JSON");
      else { rmSync(path); symlinkSync(join(e.root, "outside"), path); }
      expect(() => assembleShards(e.incoming, e.output, identity)).toThrow("invalid-coverage-evidence");
    }
  });

  it("validates the run identity and refuses duplicate sealing or invalid shard numbers", () => {
    const e = evidence(); expect(() => sealShard(e.first, identity, 1)).toThrow("invalid-coverage-evidence");
    for (const index of [0, 5, 1.5, NaN]) expect(() => sealShard(e.first, identity, index)).toThrow("invalid-coverage-evidence");
    for (const patch of [{ source: "short" }, { runId: "../123" }, { attempt: "0" }, { extra: true }]) {
      expect(() => assembleShards(e.incoming, e.output, { ...identity, ...patch })).toThrow("invalid-coverage-evidence");
    }
  });
});

function inventoryFixture() {
  const root = temporary(), file = join(root, "tests", "example.test.ts");
  // Parameterized cases may intentionally share a title. Preserve multiplicity.
  const discovery = ["suite > repeated", "suite > repeated", "standalone"].map(name => ({ file, name }));
  const assertions = [
    { ancestorTitles: ["suite"], title: "repeated", status: "passed", failureMessages: [] },
    { ancestorTitles: ["suite"], title: "repeated", status: "passed", failureMessages: [] },
    { ancestorTitles: [], title: "standalone", status: "passed", failureMessages: [] },
  ];
  const report = { success: true, numTotalTests: 3, numPassedTests: 3, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0,
    testResults: [{ name: file, status: "passed", assertionResults: assertions }] };
  return { root, discovery, report };
}
describe("native merged test inventory", () => {
  it("requires every discovered case, preserving parameterized title multiplicity", () => {
    const f = inventoryFixture(); expect(verifyTestInventory(f.discovery, f.report, f.root)).toEqual({ files: 1, tests: 3 });
    f.report.testResults[0]!.assertionResults.reverse(); expect(verifyTestInventory(f.discovery, f.report, f.root).tests).toBe(3);
  });
  it.each(["missing", "duplicate", "extra", "failed", "skipped", "summary", "empty", "foreign-file", "suite-failed"])("rejects %s merged cases", mode => {
    const f = inventoryFixture(), cases = f.report.testResults[0]!.assertionResults;
    if (mode === "missing") cases.pop();
    if (mode === "duplicate") cases.push(cases[0]!);
    if (mode === "extra") cases[0]!.title = "unexpected";
    if (mode === "failed") cases[0]!.status = "failed";
    if (mode === "skipped") cases[0]!.status = "pending";
    if (mode === "summary") f.report.numPassedTests = 2;
    if (mode === "empty") f.discovery.length = 0;
    if (mode === "foreign-file") f.report.testResults[0]!.name = "/outside/tests/example.test.ts";
    if (mode === "suite-failed") f.report.testResults[0]!.status = "failed";
    expect(() => verifyTestInventory(f.discovery, f.report, f.root)).toThrow("incomplete-coverage-test-inventory");
  });
  it("fails closed for malformed summaries, paths and assertions", () => {
    const f = inventoryFixture();
    for (const report of [null, {}, { ...f.report, success: false }, { ...f.report, numTodoTests: 1 }, { ...f.report, numPendingTests: 1 },
      { ...f.report, numFailedTests: 1 }, { ...f.report, testResults: [] }]) expect(() => verifyTestInventory(f.discovery, report, f.root)).toThrow();
    for (const discovery of [null, {}, [{ file: "relative", name: "test" }], [{ file: f.discovery[0]!.file, name: "" }]]) {
      expect(() => verifyTestInventory(discovery, f.report, f.root)).toThrow();
    }
  });
  it("validates CLI argument boundaries and executes the same verifier", () => {
    for (const args of [[], ["unknown"], ["seal"], ["assemble"], ["verify"]]) expect(() => main(args)).toThrow();
    const f = inventoryFixture(), discovered = join(f.root, "discovery.json"), result = join(f.root, "result.json");
    writeFileSync(discovered, JSON.stringify(f.discovery)); writeFileSync(result, JSON.stringify(f.report));
    expect(main(["verify", discovered, result], f.root)).toEqual({ files: 1, tests: 3 });
    const e = evidence(); expect(main(["assemble", identity.source, identity.runId, identity.attempt, e.incoming, e.output])).toBe(4);
    const directory = join(e.root, "new-shard"); mkdirSync(directory);
    writeFileSync(join(directory, "report.json"), "{}");
    expect(main(["seal", identity.source, identity.runId, identity.attempt, "4", directory])).toMatchObject({ ...identity, index: 4 });
  });
  it("contains malformed or missing CLI evidence behind a bounded diagnostic", () => {
    const root = temporary(), path = join(root, "invalid.json");
    writeFileSync(path, '{"sensitiveFixture":untrusted');
    expect(() => main(["verify", path, path], root)).toThrow("invalid-coverage-evidence");
    expect(() => main(["verify", join(root, "missing.json"), path], root)).toThrow("invalid-coverage-evidence");
  });
});

describe("mandatory complete CI coverage gate", () => {
  it("schedules every shard within the existing runner and timeout policy", () => {
    const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
    const shard = workflow.split("\n  test_shards:")[1]?.split("\n  build-test:")[0];
    expect(shard).toBeDefined();
    expect(shard).toContain("shard: [1, 2, 3, 4]"); expect(shard).toContain("fail-fast: false");
    expect(shard).toContain("timeout-minutes: 30"); expect(shard).toContain("group: Public CI - Quarantined");
    expect(shard).toContain("--config vitest.shard.config.ts"); expect(shard).toContain("--coverage");
    expect(shard).toContain("verify-coverage-shards.mjs seal"); expect(shard).toContain("if-no-files-found: error");
    expect(workflow).not.toContain("ubuntu-latest"); expect(workflow).not.toContain("id-token: write");
  });

  it("makes failed, skipped, cancelled or missing prerequisites fail the required aggregator", () => {
    const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
    const aggregate = workflow.split("\n  build-test:")[1]!.split("\n  # BEGIN PLASIUS PUBLIC")[0]!;
    expect(aggregate).toContain("needs: [trusted_head, test_shards]"); expect(aggregate).toContain("always()");
    const guard = aggregate.split("      - name: Require every validation shard\n")[1]?.split("\n      - ")[0]?.split("        run: |\n")[1];
    expect(guard).toBeDefined();
    for (const head of ["success", "failure", "skipped", "cancelled", ""]) for (const shards of ["success", "failure", "skipped", "cancelled", ""]) {
      const result = spawnSync("bash", ["-c", guard!], { env: { ...process.env, TRUST_RESULT: head, SHARDS_RESULT: shards }, encoding: "utf8" });
      expect(result.status, `${head}/${shards}`).toBe(head === "success" && shards === "success" ? 0 : 1);
    }
    expect(aggregate).toContain("digest-mismatch: error");
    expect(aggregate).toContain("verify-coverage-shards.mjs assemble");
    expect(aggregate).toContain("vitest.mjs list --json");
    expect(aggregate).toContain("--merge-reports=.vitest/merged --coverage");
    expect(aggregate).toContain("verify-coverage-shards.mjs verify");
    expect(aggregate).toContain("npm run posttest:coverage");
    expect(aggregate).not.toContain("--config vitest.shard.config.ts");
    const config = readFileSync(new URL("../vitest.config.ts", import.meta.url), "utf8");
    expect(config).toContain("thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 }");
  });
});
