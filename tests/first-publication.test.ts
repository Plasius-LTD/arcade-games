import { describe, expect, it, vi } from "vitest";
import { fileURLToPath } from "node:url";
// Dependency-free release tooling deliberately runs without a TypeScript loader.
// @ts-expect-error Repository-local release script has no public declarations.
import { runFirstPublication, verifyFirstPublication } from "../scripts/verify-first-publication.mjs";

const sha = "a".repeat(40);
const descriptor = { repository: "Plasius-LTD/game-runtime", packageName: "@plasius/game-runtime", version: "0.1.0" };
const valid = {
  descriptor,
  repository: "Plasius-LTD/game-runtime",
  packageName: "@plasius/game-runtime",
  version: "0.1.0",
  optIn: "true",
  credentialPresent: true,
  ref: "refs/heads/main",
  workflowRef: "Plasius-LTD/game-runtime/.github/workflows/cd.yml@refs/heads/main",
  eventName: "workflow_dispatch",
  expectedCommitSha: sha,
  checkedOutSha: sha,
  workflowSha: sha,
};

describe("one-time arcade package registration", () => {
  it.each(["game-runtime", "game-multiplayer", "arcade-games"])("refuses the retired valid enrollment for %s before requesting npm", async name => {
    const registry = vi.fn().mockResolvedValue({ status: 404 });
    await expect(verifyFirstPublication({ ...valid, descriptor: { ...descriptor, repository: `Plasius-LTD/${name}`, packageName: `@plasius/${name}` }, repository: `Plasius-LTD/${name}`, packageName: `@plasius/${name}`,
      workflowRef: `Plasius-LTD/${name}/.github/workflows/cd.yml@refs/heads/main` }, registry)).rejects.toThrow("retired");
    expect(registry).not.toHaveBeenCalled();
  });

  it.each([
    { repository: "another-owner/game-runtime" }, { repository: "Plasius-LTD/other" },
    { packageName: "@plasius/arcade-games" }, { version: "0.1.1" }, { version: "0.1.0-beta.0" },
    { optIn: "false" }, { optIn: true }, { credentialPresent: false }, { credentialPresent: "true" },
    { ref: "refs/heads/release" }, { workflowRef: "Plasius-LTD/game-runtime/.github/workflows/other.yml@refs/heads/main" },
    { workflowRef: "Plasius-LTD/game-runtime/.github/workflows/cd.yml@refs/heads/feature" },
    { eventName: "push" }, { expectedCommitSha: "short" }, { expectedCommitSha: undefined },
    { checkedOutSha: "b".repeat(40) }, { workflowSha: "b".repeat(40) },
  ])("rejects invalid admission before any request: %j", async override => {
    const registry = vi.fn();
    await expect(verifyFirstPublication({ ...valid, ...override }, registry)).rejects.toThrow("admission");
    expect(registry).not.toHaveBeenCalled();
  });

  it.each([200, 301, 302, 401, 403, 410, 429, 500, undefined])("does not mistake status %s for absence", async status => {
    await expect(verifyFirstPublication(valid, vi.fn().mockResolvedValue({ status }))).rejects.toThrow("retired");
  });

  it("refuses without starting network, redirect or timeout operations", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      for (const reason of [new TypeError("network"), new TypeError("redirect"), new DOMException("expired", "TimeoutError")]) {
        await expect(verifyFirstPublication(valid, vi.fn().mockRejectedValue(reason))).rejects.toThrow();
      }
      expect(timeout).not.toHaveBeenCalled();
    } finally { timeout.mockRestore(); }
  });

  it("refuses without reading credentials or trusting an injected admission callback", async () => {
    const verify = vi.fn().mockResolvedValue(undefined), report = vi.fn();
    const readDescriptor = vi.fn(() => descriptor);
    const env = new Proxy({}, { get: () => { throw new Error("private value must not be read"); } });
    expect(await runFirstPublication(env, { verify, report, readDescriptor })).toBe(1);
    expect(verify).not.toHaveBeenCalled();
    expect(readDescriptor).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledExactlyOnceWith("First-publication verification failed; credential registration is retired.\n");
  });

  it("runs the actual CLI boundary without network when the managed credential is absent", async () => {
    const argv = process.argv;
    const exitCode = process.exitCode;
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    vi.stubEnv("NPM_TOKEN", "");
    process.argv = [process.execPath, fileURLToPath(new URL("../scripts/verify-first-publication.mjs", import.meta.url))];
    try {
      vi.resetModules();
      // @ts-expect-error Exercise the dependency-free JavaScript CLI entry point.
      await import("../scripts/verify-first-publication.mjs");
      expect(process.exitCode).toBe(1);
      expect(stderr).toHaveBeenCalledExactlyOnceWith("First-publication verification failed; credential registration is retired.\n");
    } finally {
      process.argv = argv; process.exitCode = exitCode; stderr.mockRestore(); vi.unstubAllEnvs();
    }
  });
});
