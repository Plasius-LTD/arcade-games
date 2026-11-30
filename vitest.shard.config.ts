import { defineConfig } from "vitest/config";
import ordinary from "./vitest.config.js";

// A partial shard cannot evaluate whole-package coverage. The required merge
// job uses the ordinary configuration and its unchanged four 80% thresholds.
export default defineConfig({ ...ordinary, test: { ...ordinary.test,
  coverage: { ...ordinary.test!.coverage, thresholds: undefined },
} });
