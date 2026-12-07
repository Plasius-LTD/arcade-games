import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const maximumBytes = 8 * 1024 * 1024;
const read = path => readFileSync(resolve(root, path), "utf8");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

function notices(inputs) {
  const directories = new Set([root]);
  for (const input of Object.keys(inputs)) {
    if (!input.startsWith("node_modules/")) continue;
    let directory = dirname(resolve(root, input));
    while (directory !== root) {
      const path = resolve(directory, "package.json");
      if (existsSync(path) && JSON.parse(readFileSync(path, "utf8")).name) { directories.add(directory); break; }
      directory = dirname(directory);
    }
  }
  return [...directories].sort().map(directory => {
    const manifest = JSON.parse(readFileSync(resolve(directory, "package.json"), "utf8"));
    const names = readdirSync(directory).filter(name => /^(?:licen[cs]e|notice)(?:\.(?:md|txt))?$/i.test(name)).sort();
    if (!names.some(name => /^licen[cs]e/i.test(name))) throw new TypeError("Missing bundled dependency licence");
    return `${manifest.name}@${manifest.version}\n${names.map(name => readFileSync(resolve(directory, name), "utf8")).join("\n")}\n`;
  }).join("\n-----\n\n");
}

/** Compile the already-tested controller, without a development server or runtime CDN imports. */
export async function createReviewFiles(identity, { html = read("tests/fixtures/prism-play.html"), compile = build } = {}) {
  if (!/^[a-f0-9]{40}$/.test(identity.sourceCommit ?? "") ||
      !/^[1-9][0-9]{0,19}$/.test(identity.runId ?? "") || !/^[1-9][0-9]{0,8}$/.test(identity.runAttempt ?? "")) {
    throw new TypeError("Invalid review identity");
  }
  const scripts = [...html.matchAll(/<script\b/g)], styles = [...html.matchAll(/<style\b/g)];
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  const style = html.match(/<style>([\s\S]*?)<\/style>/);
  if (scripts.length !== 1 || styles.length !== 1 || !script || !style || !html.includes('<html lang="en">') ||
      /(?:src|href)\s*=\s*["'](?:https?:|\/\/)|url\s*\(/i.test(html)) throw new TypeError("Unexpected review fixture");
  const result = await compile({ stdin: { contents: script[1].replaceAll("from '/src/", "from './src/"), resolveDir: root, sourcefile: "prism-review-controller.js" },
    outfile: "game.js", bundle: true, platform: "browser", target: "es2022", format: "esm", write: false,
    metafile: true, sourcemap: false, legalComments: "inline", minify: true, logLevel: "warning" });
  const outputs = Object.values(result.metafile.outputs);
  if (result.outputFiles.length !== 1 || basename(result.outputFiles[0].path) !== "game.js" ||
      outputs.length !== 1 || outputs.some(output => output.imports.length > 0)) throw new TypeError("Unexpected review output");
  const content = html.replace(script[0], '<script type="module" src="./game.js"></script>')
    .replace(style[0], '<link rel="stylesheet" href="./game.css">')
    .replace('<html lang="en">', '<html lang="en" data-arcade-review="1" data-review-scope="__ARCADE_REVIEW_SCOPE__">')
    .replaceAll("Prism Breaker", "3D Paddle — Review");
  const files = { "index.html": Buffer.from(content), "game.css": Buffer.from(style[1]),
    "game.js": Buffer.from(result.outputFiles[0].contents), "NOTICE.txt": Buffer.from(notices(result.metafile.inputs)) };
  if (Object.values(files).reduce((total, bytes) => total + bytes.length, 0) > maximumBytes) throw new TypeError("Review artifact too large");
  const pkg = JSON.parse(read("package.json"));
  const manifest = { schemaVersion: 1, kind: "arcade-review", gameId: "prism-breaker",
    packageName: pkg.name, packageVersion: pkg.version, sourceCommit: identity.sourceCommit,
    repository: "Plasius-LTD/arcade-games", workflow: ".github/workflows/cd.yml", runId: identity.runId, runAttempt: identity.runAttempt,
    files: Object.entries(files).map(([path, bytes]) => ({ path, bytes: bytes.length, sha256: hash(bytes) })) };
  return { manifest, files };
}

/** Never remove or overwrite existing content, and never write review output into public dist. */
export async function buildReviewArtifact({ outDir = "output/review", ...identity }) {
  const output = resolve(outDir), fromRoot = relative(root, output), toRoot = relative(output, root);
  if (!toRoot || (!toRoot.startsWith("..") && !isAbsolute(toRoot)) ||
      (!fromRoot.startsWith("..") && !isAbsolute(fromRoot) && !fromRoot.startsWith("output/"))) throw new TypeError("Unsafe review output");
  if (existsSync(output) && readdirSync(output).length) throw new TypeError("Review output must be empty");
  const { manifest, files } = await createReviewFiles(identity);
  mkdirSync(output, { recursive: true });
  for (const [name, bytes] of Object.entries(files)) writeFileSync(resolve(output, name), bytes, { flag: "wx" });
  writeFileSync(resolve(output, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
  return manifest;
}

export async function main(argv = process.argv.slice(2), env = process.env, run = buildReviewArtifact) {
  if (argv.length) throw new TypeError("Unsupported review arguments");
  return run({ outDir: "output/review", sourceCommit: env.GITHUB_SHA, runId: env.GITHUB_RUN_ID, runAttempt: env.GITHUB_RUN_ATTEMPT });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
