import { createRequire } from "node:module";
import { expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { minimatch } = require("minimatch");
const matcher = require("picomatch");

it("keeps independent installed-engine case-sensitive decisions isolated", () => {
  const pattern = "arcade-options-case.txt";
  const options = JSON.parse('{"__proto__":{"nocase":true}}');
  expect(minimatch(pattern.toUpperCase(), pattern, options)).toBe(false);
  expect(minimatch(pattern.toUpperCase(), pattern)).toBe(false);
  expect(minimatch(pattern.toUpperCase(), pattern, {})).toBe(false);
  expect(minimatch(pattern.toUpperCase(), pattern, { nocase: true })).toBe(true);
  expect(minimatch(pattern, pattern)).toBe(true);
});

it("retains hidden-file denial after own special keys and explicit ordinary options", () => {
  const pattern = "*arcade-options-dot.txt";
  const candidate = ".ARCADE-OPTIONS-DOT.TXT";
  const options = Object.defineProperty({ nocase: true }, "__proto__", {
    enumerable: true, value: { dot: true },
  });
  expect(minimatch(candidate, pattern, options)).toBe(false);
  expect(minimatch(candidate, pattern, { nocase: true })).toBe(false);
  expect(minimatch(candidate, pattern)).toBe(false);
  expect(minimatch(candidate, pattern, { dot: true, nocase: true })).toBe(true);
});

it("preserves the Plasius alias's option boundary and ordinary discovery behavior", () => {
  expect(() => matcher("*", JSON.parse('{"__proto__":{"dot":true}}'))).toThrow("Unsupported glob option");
  const include = matcher("**/*.ts", { ignore: "generated/**" });
  expect(include("src/game.ts")).toBe(true);
  expect(include("generated/game.ts")).toBe(false);
  expect(include(".private/game.ts")).toBe(false);
  expect(matcher("**/*.ts", { dot: true })(".private/game.ts")).toBe(true);
  expect(matcher.scan("src/**/*.ts").base).toBe("src");
});
