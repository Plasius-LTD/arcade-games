import { createSchema, field } from "@plasius/schema";
import { distinct, exact, integer, parseRecord } from "../../validation.js";
import { listPrismChallenges, readPrismChallenge } from "./challenges.js";
import { createPrismRules, PRISM_PROFILES, type PrismProfileId } from "./rules.js";
import type { PrismMasteryGoal } from "./mastery.js";

/** Host-owned sequence identity. Only trusted, ended attempts may be projected. */
export interface PrismCleanStreakAttempt {
  attempt: number; challengeId: string; profile: PrismProfileId;
  slots: readonly string[]; outcome: "completed" | "lost" | "abandoned";
}
interface Receipt {
  attempt: number; challengeId: string; profile: PrismProfileId; players: 1 | 2;
  outcome: PrismCleanStreakAttempt["outcome"]; tick: number; drains: number;
}
/** Bounded game-owned facts; validation does not authenticate their history. */
export interface PrismCleanStreak {
  type: "prismCleanStreak"; version: "1.0.0"; recent: string[]; best: number; last: Receipt | null;
}
const identity = {
  attempt: integer(1, 0x7fffffff), challengeId: field.string().enum(listPrismChallenges()),
  profile: field.string().enum(Object.keys(PRISM_PROFILES)), outcome: field.string().enum(["completed", "lost", "abandoned"]),
};
const attemptSchema = createSchema({ ...identity,
  slots: field.array(field.string().pattern(/^[a-zA-Z0-9_-]{1,32}$/)).min(1).max(2),
}, "prismCleanStreakAttempt", exact);
const progressSchema = createSchema({
  recent: field.array(field.string().enum(listPrismChallenges())).max(5), best: integer(0, 5),
  last: field.object({ ...identity, players: integer(1, 2), tick: integer(0, 0x7fffffff), drains: integer(0, 5) }).optional(),
}, "prismCleanStreak", exact);

/** Strict detached history; inconsistent receipts and invented progress fail. */
export function parsePrismCleanStreak(raw: unknown): PrismCleanStreak {
  const progress = parseRecord<PrismCleanStreak>(raw, progressSchema, 4096);
  progress.last ??= null;
  const { recent, best, last } = progress;
  if (!distinct(recent) || best < recent.length || (!last && (best !== 0 || recent.length !== 0))
    || (last && (best > last.attempt || recent.length > last.attempt
      || last.drains > PRISM_PROFILES[last.profile].lives || last.drains > last.tick
      || (last.outcome === "lost") !== (last.drains === PRISM_PROFILES[last.profile].lives)
      || (last.outcome === "completed" && last.tick === 0)
      || (last.outcome === "completed" && last.drains === 0) !== (recent.length > 0)
      || (recent.length > 0 && recent.at(-1) !== last.challengeId)))) throw new TypeError("invalid-prism-streak");
  return progress;
}

/** Fresh projection. The host owns storage and the authoritative attempt ordinal. */
export function createPrismCleanStreak(): PrismCleanStreak {
  return { type: "prismCleanStreak", version: "1.0.0", recent: [], best: 0, last: null };
}

/** A finite objective based on the best clean streak, never elapsed time. */
export function inspectPrismCleanStreak(raw: unknown): PrismMasteryGoal {
  const { best } = parsePrismCleanStreak(raw);
  return { id: "clean-streak", objectiveKey: "arcade.games.prism-breaker.mastery.clean-streak", current: best, target: 5, complete: best === 5 };
}

/** Project one trusted outcome against current account state atomically in the host.
 * Exact last receipts are idempotent; old, skipped or conflicting ordinals fail.
 * This function provides neither authority nor an account transaction boundary.
 */
export function applyPrismCleanStreak(raw: unknown, input: PrismCleanStreakAttempt,
  rawState: unknown): { progress: PrismCleanStreak; unlocked: string[] } {
  const before = parsePrismCleanStreak(raw);
  if (!input || Object.keys(input).sort().join() !== "attempt,challengeId,outcome,profile,slots") throw new TypeError("invalid-prism-attempt");
  const attempt = parseRecord<PrismCleanStreakAttempt>({ ...input, type: "prismCleanStreakAttempt", version: "1.0.0" }, attemptSchema, 1024);
  const state = createPrismRules(readPrismChallenge(attempt.challengeId), attempt.slots, attempt.profile).parseState(rawState);
  if (attempt.outcome === "completed" ? state.phase !== "stage-complete"
    : attempt.outcome === "lost" ? state.phase !== "lost"
      : state.phase !== "ready" && state.phase !== "playing") throw new TypeError("prism-streak-requires-ended-attempt");
  const receipt: Receipt = { attempt: attempt.attempt, challengeId: attempt.challengeId, profile: attempt.profile,
    players: attempt.slots.length as 1 | 2, outcome: attempt.outcome, tick: state.tick, drains: state.drains };
  if (before.last?.attempt === receipt.attempt && (Object.keys(receipt) as (keyof Receipt)[]).every(key => before.last![key] === receipt[key]))
    return { progress: before, unlocked: [] };
  if (receipt.attempt !== (before.last?.attempt ?? 0) + 1) throw new TypeError("invalid-prism-attempt-sequence");
  const samePartition = before.last?.profile === receipt.profile && before.last.players === receipt.players;
  const recent = receipt.outcome === "completed" && receipt.drains === 0
    ? samePartition && !before.recent.includes(receipt.challengeId) ? [...before.recent, receipt.challengeId].slice(-5) : [receipt.challengeId]
    : [];
  const progress = parsePrismCleanStreak({ ...before, recent, best: Math.max(before.best, recent.length), last: receipt });
  return { progress, unlocked: before.best < 5 && progress.best === 5 ? ["clean-streak"] : [] };
}
