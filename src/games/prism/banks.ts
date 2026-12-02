import { createSchema, field } from "@plasius/schema";
import { exact, integer, parseRecord, slug } from "../../validation.js";
import { createPrismRules, PRISM_PROFILES, type PrismIntent, type PrismProfileId, type PrismState } from "./rules.js";

/** Private game trace stored alongside the core state by the future runtime. */
export interface PrismBankTrace {
  type: "prismBankTrace"; version: "1.0.0"; stageId: string; profile: PrismProfileId;
  slots: string[]; tick: number; armed: boolean; banked: boolean; hits: number;
}
/** Private inline checkpoint shape; binding remains in parseTrace. */
export const prismBankTraceShape = {
  stageId: slug(), profile: field.string().enum(Object.keys(PRISM_PROFILES)),
  slots: field.array(field.string().pattern(/^[a-zA-Z0-9_-]{1,32}$/)).min(1).max(2),
  tick: integer(0, 0x7fffffff), armed: field.boolean(), banked: field.boolean(), hits: integer(0, 192),
};
const traceSchema = createSchema(prismBankTraceShape, "prismBankTrace", exact);

/** Extend the existing rule advance with game-specific facts, never another
 * trajectory, clock or authority. The host must preserve state and trace together.
 */
export function createPrismBankRules(stage: unknown, slots: readonly string[], profile: PrismProfileId) {
  const core = createPrismRules(stage, slots, profile);
  function bindTrace(raw: unknown, state: PrismState): PrismBankTrace {
    const trace = parseRecord<PrismBankTrace>(raw, traceSchema, 4096);
    const returns = state.paddleHits.reduce((sum, n) => sum + n, 0);
    if (trace.stageId !== state.stageId || trace.profile !== state.profile || trace.tick !== state.tick
      || trace.slots.length !== state.paddles.length || trace.slots.some((slot, i) => slot !== state.paddles[i]!.slot)
      || trace.hits > state.hits || trace.hits > returns || (trace.banked && !trace.armed)
      || (trace.armed && (state.phase !== "playing" || returns === 0))) throw new TypeError("invalid-prism-bank-trace");
    return trace;
  }
  function initialTrace(): PrismBankTrace {
    const state = core.initialState();
    return { type: "prismBankTrace", version: "1.0.0", stageId: state.stageId, profile: state.profile,
      slots: state.paddles.map(p => p.slot), tick: 0, armed: false, banked: false, hits: 0 };
  }
  function parseTrace(raw: unknown, rawState: unknown): PrismBankTrace {
    return bindTrace(raw, core.parseState(rawState));
  }
  function step(rawState: unknown, rawTrace: unknown, commands: readonly PrismIntent[]) {
    const state = core.parseState(rawState), trace = bindTrace(rawTrace, state);
    const result = core.stepWithEvents(state, commands);
    for (const event of result.events) {
      if (event.kind === "paddle-return") { trace.armed = true; trace.banked = false; }
      else if (event.kind === "wall" && event.axis !== 2) {
        if (trace.armed) trace.banked = true;
      } else {
        if (event.kind === "target" && trace.armed && trace.banked) trace.hits++;
        trace.armed = false; trace.banked = false;
      }
    }
    trace.tick = result.state.tick;
    return { ...result, trace: bindTrace(trace, result.state) };
  }
  return { initialState: core.initialState, parseState: core.parseState, initialTrace, parseTrace, step };
}
