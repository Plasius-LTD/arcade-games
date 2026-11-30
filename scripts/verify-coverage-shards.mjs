import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { createSchema, field } from "@plasius/schema";

export const SHARD_COUNT = 4;
const MAX_REPORT_BYTES = 32 * 1024 * 1024;
const exact = { version: "1.0.0", identity: "exact", unknownFields: "reject" };
const runShape = {
  source: field.string().pattern(/^[a-f0-9]{40}$/),
  runId: field.string().pattern(/^[1-9][0-9]{0,19}$/),
  attempt: field.string().pattern(/^[1-9][0-9]{0,9}$/),
};
const runSchema = createSchema(runShape, "arcadeCoverageRun", exact);
const receiptSchema = createSchema({ ...runShape,
  index: field.number().validator(value => Number.isInteger(value) && value >= 1 && value <= SHARD_COUNT),
  count: field.number().validator(value => value === SHARD_COUNT),
  reportSha256: field.string().pattern(/^[a-f0-9]{64}$/),
}, "arcadeCoverageShard", exact);
const invalid = () => { throw new Error("invalid-coverage-evidence"); };
const incomplete = () => { throw new Error("incomplete-coverage-test-inventory"); };
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
function runIdentity(value) {
  if (!value || Object.keys(value).sort().join() !== "attempt,runId,source") invalid();
  const result = runSchema.validate({ ...value, type: "arcadeCoverageRun", version: "1.0.0" });
  if (!result.valid) invalid();
  return { source: result.value.source, runId: result.value.runId, attempt: result.value.attempt };
}
function regularFile(path, maximum = MAX_REPORT_BYTES) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size < 1 || stat.size > maximum) invalid();
  const bytes = readFileSync(path);
  if (bytes.length !== stat.size) invalid();
  return bytes;
}
function evidenceBoundary(operation) {
  try { return operation(); } catch { return invalid(); }
}

/** Seal the native report without interpreting or replacing Vitest coverage. */
export function sealShard(directory, identity, index) {
  return evidenceBoundary(() => {
    const run = runIdentity(identity);
    const receipt = { type: "arcadeCoverageShard", version: "1.0.0", ...run, index, count: SHARD_COUNT,
      reportSha256: digest(regularFile(join(directory, "report.json"))) };
    if (!receiptSchema.validate(receipt).valid) invalid();
    writeFileSync(join(directory, "receipt.json"), JSON.stringify(receipt) + "\n", { flag: "wx" });
    return receipt;
  });
}

/** Only same-run, exact-source reports may reach Vitest's native merge. The
 * Actions download is confined to the current run and verifies artifact digests.
 */
export function assembleShards(incoming, output, identity) {
  return evidenceBoundary(() => {
    const run = runIdentity(identity);
    const names = Array.from({ length: SHARD_COUNT }, (_, i) => `arcade-shard-${i + 1}-${run.attempt}`);
    if (readdirSync(incoming).sort().join("\0") !== names.sort().join("\0")) invalid();
    const reports = names.map((name, offset) => {
      const directory = join(incoming, name);
      if (!lstatSync(directory).isDirectory() || readdirSync(directory).sort().join() !== "receipt.json,report.json") invalid();
      const parsed = receiptSchema.validate(JSON.parse(regularFile(join(directory, "receipt.json"), 4096).toString("utf8")));
      if (!parsed.valid) invalid();
      const receipt = parsed.value, bytes = regularFile(join(directory, "report.json"));
      if (receipt.source !== run.source || receipt.runId !== run.runId || receipt.attempt !== run.attempt
        || receipt.index !== offset + 1 || receipt.reportSha256 !== digest(bytes)) invalid();
      return bytes;
    });
    mkdirSync(output, { recursive: true });
    if (readdirSync(output).length) invalid();
    reports.forEach((bytes, index) => writeFileSync(join(output, `shard-${index + 1}.json`), bytes, { flag: "wx" }));
    return reports.length;
  });
}

/** Match every passed native case against fresh discovery, including repeated
 * parameterized titles. Aggregate percentages alone cannot prove completeness.
 */
export function verifyTestInventory(discovery, report, root = process.cwd()) {
  try {
    if (!Array.isArray(discovery) || discovery.length < 1 || discovery.length > 20_000 || !report
      || report.success !== true || report.numTotalTests !== discovery.length || report.numPassedTests !== discovery.length
      || report.numFailedTests !== 0 || report.numPendingTests !== 0 || report.numTodoTests !== 0
      || !Array.isArray(report.testResults)) incomplete();
    const files = new Set(), expected = new Map();
    const fileKey = file => {
      if (typeof file !== "string" || !isAbsolute(file) || file.includes("\0")) incomplete();
      const name = relative(root, file).replaceAll("\\", "/");
      if (!name.startsWith("tests/") || name.includes("../")) incomplete();
      return name;
    };
    for (const item of discovery) {
      if (!item || typeof item.name !== "string" || !item.name || item.name.length > 4096) incomplete();
      const file = fileKey(item.file); files.add(file);
      const key = `${file}\0${item.name}`; expected.set(key, (expected.get(key) ?? 0) + 1);
    }
    const observedFiles = new Set();
    let observed = 0;
    for (const suite of report.testResults) {
      const file = fileKey(suite.name);
      if (!files.has(file) || observedFiles.has(file) || suite.status !== "passed" || !Array.isArray(suite.assertionResults)) incomplete();
      observedFiles.add(file);
      for (const test of suite.assertionResults) {
        if (test.status !== "passed" || !Array.isArray(test.ancestorTitles) || test.ancestorTitles.some(title => typeof title !== "string")
          || typeof test.title !== "string" || !test.title || !Array.isArray(test.failureMessages) || test.failureMessages.length) incomplete();
        const key = `${file}\0${[...test.ancestorTitles, test.title].join(" > ")}`;
        const remaining = expected.get(key) ?? 0;
        if (!remaining) incomplete();
        expected.set(key, remaining - 1); observed++;
      }
    }
    if (observed !== discovery.length || observedFiles.size !== files.size || [...expected.values()].some(count => count !== 0)) incomplete();
    return { files: files.size, tests: observed };
  } catch { return incomplete(); }
}

/** CLI is intentionally limited to the three required CI handoffs. */
export function main(argv = process.argv.slice(2), root = process.cwd()) {
  const [command, ...args] = argv;
  if (command === "seal" && args.length === 5) {
    const [source, runId, attempt, index, directory] = args;
    return sealShard(directory, { source, runId, attempt }, Number(index));
  }
  if (command === "assemble" && args.length === 5) {
    const [source, runId, attempt, incoming, output] = args;
    return assembleShards(incoming, output, { source, runId, attempt });
  }
  if (command === "verify" && args.length === 2) {
    const [discovery, report] = evidenceBoundary(() => args.map(path => JSON.parse(regularFile(path).toString("utf8"))));
    return verifyTestInventory(discovery, report, root);
  }
  throw new Error("invalid-coverage-command");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(main())); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
