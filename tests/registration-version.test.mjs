import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readVersionReservations, runReservationCommand } from "../scripts/release-version-reservations.mjs";

test("the actual checkout refuses the staged version and permits the separate public allocation", () => {
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const repository = new URL(manifest.repository.url.replace(/^git\+/u, "")).pathname.slice(1).replace(/\.git$/u, "");
  const file = new URL("../.github/npm-version-reservations.json", import.meta.url);
  const identity = { packageName: manifest.name, repository };
  assert.deepEqual(readVersionReservations(file, identity), ["0.1.0"]);
  const errors = [];
  assert.equal(runReservationCommand(["assert-publishable", manifest.name, "0.1.0", repository], { file, error: line => errors.push(line) }), 1);
  assert.deepEqual(errors, ["npm version reservation check failed.\n"]);
  assert.equal(runReservationCommand(["assert-publishable", manifest.name, "0.1.1", repository], { file }), 0);
});
