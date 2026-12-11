import { createSchema, field } from "@plasius/schema";
import { parseInput, type GameInput, type GameRules, type StepContext } from "@plasius/game-runtime";
import { distinct, exact, integer, parseRecord } from "../../validation.js";
import { createPrismBankRules, prismBankTraceShape, type PrismBankTrace } from "./banks.js";
import { listPrismChallenges, readPrismChallenge } from "./challenges.js";
import { listPrismBoardChallenges, readPrismBoardChallenge, readPrismBoardLesson, readPrismBoardEndless } from "./board.js";
import { generatePrismEndlessRoom, readPrismEndlessRoom, readPrismEndlessIdentity, prismEndlessRecipeShape, type PrismEndlessRecipe } from "./endless.js";
import { projectPrismFeedback, type PrismFeedback } from "./feedback.js";
import { prismStateShape, PRISM_PROFILES, type PrismProfileId, type PrismStage, type PrismState } from "./rules.js";
import { PRISM_TUTORIAL_IDS, readPrismTutorial } from "./tutorial.js";

/** Private configuration. Hosts bind slots to authenticated room members. */
export interface PrismSessionOptions {
  mode: "campaign" | "tutorial" | "endless";
  profile: PrismProfileId;
  slots: readonly string[];
  startAt?: number;
  layout?: "board";
}
/** Game-owned state only. The released runtime owns ticks, queues and entropy. */
export interface PrismSessionState {
  type: "prismSessionState"; version: "1.0.0";
  mode: PrismSessionOptions["mode"]; profile: PrismProfileId; slots: string[];
  layout?: "board";
  startAt: number; index: number; attempt: number; actions: number;
  core: PrismState | null; trace: PrismBankTrace | null;
  recipe: PrismEndlessRecipe | null; recent: string[]; feedback: PrismFeedback;
}

const MAX_ATTEMPT = 0x7fffffff, MAX_ROUND = 1_000_000;
const modes = ["campaign", "tutorial", "endless"];
const slot = () => field.string().pattern(/^[a-zA-Z0-9_-]{1,32}$/);
const optionsShape = {
  mode: field.string().enum(modes), profile: field.string().enum(Object.keys(PRISM_PROFILES)),
  slots: field.array(slot()).min(1).max(2), startAt: integer(1, 30), layout: field.string().enum(["board"]).optional(),
};
const optionsSchema = createSchema(optionsShape, "prismSessionOptions", exact);
const identity = (type: string) => ({ type: field.string().enum([type]), version: field.string().enum(["1.0.0"]) });
const feedbackKeys = ["launched", "complete", "life-lost", "run-ended", "targets-damaged", "targets-cleared", "relays-opened", "returns", "contacts"]
  .map(suffix => `arcade.games.prism-breaker.feedback.${suffix}`);
const stateSchema = createSchema({
  ...optionsShape, index: integer(0, MAX_ROUND), attempt: integer(1, MAX_ATTEMPT), actions: integer(0, 6),
  core: field.object({ ...identity("prismState"), ...prismStateShape }).optional(),
  trace: field.object({ ...identity("prismBankTrace"), ...prismBankTraceShape }).optional(),
  recipe: field.object({ ...identity("prismEndlessRecipe"), ...prismEndlessRecipeShape }).optional(),
  recent: field.array(field.string().pattern(/^pe-(banks|timing|relay|gravity)-[0-2]-[0-7]$/)).max(4),
  feedback: field.object({
    cue: field.string().enum(["level-clear", "life-loss", "brick", "bounce"]).optional(),
    messages: field.array(field.object({ key: field.string().enum(feedbackKeys),
      values: field.object({ count: integer(1, 96).optional(), remaining: integer(0, 5).optional() }),
      announce: field.string().enum(["off", "polite"]),
    })).max(6),
  }),
}, "prismSessionState", exact);
const silent = (): PrismFeedback => ({ cue: null, messages: [] });
const points = (stage: PrismStage) => stage.targets.reduce((sum, target) => sum + 75 + target.health * 25, 0);

/** Launch=1, Continue=2, Retry=4. Reject undeclared intentions before admission. */
export function parsePrismInput(raw: unknown): GameInput {
  const input = parseInput(raw);
  if (input.axes.z !== 0 || input.buttons > 7) throw new TypeError("invalid-prism-input");
  return input;
}

/** Private complete sessions using published runtime/authority contracts. Parsing
 * validates shape and content binding, never account ownership or earned history.
 */
export function createPrismSessionRules(raw: PrismSessionOptions) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)
    || Object.keys(raw).some(key => !["mode", "profile", "slots", "startAt", "layout"].includes(key))) throw new TypeError("invalid-prism-session-options");
  const config = parseRecord<Required<PrismSessionOptions>>({ ...raw, startAt: raw.startAt === undefined ? 1 : raw.startAt,
    type: "prismSessionOptions", version: "1.0.0" }, optionsSchema, 4096);
  if (!distinct([...config.slots]) || (config.mode !== "campaign" && config.startAt !== 1)) throw new TypeError("invalid-prism-session-options");
  const slots = [...config.slots].sort(), first = config.startAt - 1;
  const isBoard = config.layout === "board";
  const authored = config.mode === "campaign"
    ? isBoard ? listPrismBoardChallenges().map(readPrismBoardChallenge) : listPrismChallenges().map(readPrismChallenge)
    : config.mode === "tutorial" ? isBoard ? Array.from({ length: 6 }, (_, index) => readPrismBoardLesson(index).stage)
      : PRISM_TUTORIAL_IDS.map(id => readPrismTutorial(id).stage) : [];
  const last = config.mode === "endless" ? MAX_ROUND : authored.length - 1;
  // A single derived content cache is bounded, owns no progression and can be
  // discarded on restore. Never cache or trust an unparsed game state.
  let cache: { key: string; stage: PrismStage; rules: ReturnType<typeof createPrismBankRules>; roomKey: string | null } | undefined;
  function board(index: number, recipe: PrismEndlessRecipe | null) {
    const key = `${index}:${recipe?.choice ?? "authored"}`;
    if (cache?.key === key) return cache;
    const room = config.mode === "endless" ? (isBoard ? readPrismBoardEndless(recipe) : readPrismEndlessRoom(recipe)) : null;
    const stage = room?.stage ?? authored[index]!;
    cache = { key, stage, rules: createPrismBankRules(stage, slots, config.profile), roomKey: room?.key ?? null };
    return cache;
  }
  function parseState(value: unknown): PrismSessionState {
    const state = parseRecord<PrismSessionState>(value, stateSchema, 96 * 1024);
    state.core ??= null; state.trace ??= null; state.recipe ??= null; state.feedback.cue ??= null;
    if (state.mode !== config.mode || state.profile !== config.profile || state.startAt !== config.startAt || state.layout !== config.layout
      || state.slots.join("\0") !== slots.join("\0") || state.index < first || state.index > last
      || state.attempt < state.index - first + 1 || state.actions % 2 || !distinct(state.recent)) throw new TypeError("invalid-prism-session");
    if (config.mode === "endless") {
      if (state.recipe === null) {
        if (state.index !== 0 || state.attempt !== 1 || state.actions !== 0 || state.core || state.trace || state.recent.length
          || state.feedback.cue || state.feedback.messages.length) throw new TypeError("invalid-prism-session-preparation");
        return state;
      }
      if (state.recipe.round !== state.index || state.recent.length !== Math.min(4, state.index + 1)) throw new TypeError("invalid-prism-session-recipe");
      if (state.recent.some((key, offset) => key !== readPrismEndlessIdentity({
        ...state.recipe, round: state.index - state.recent.length + 1 + offset, choice: Number(key.at(-1)),
      }).key)) throw new TypeError("invalid-prism-session-history");
    } else if (state.recipe || state.recent.length) throw new TypeError("invalid-prism-session-recipe");
    const content = board(state.index, state.recipe);
    if (content.roomKey && state.recent.at(-1) !== content.roomKey) throw new TypeError("invalid-prism-session-history");
    state.core = content.rules.parseState(state.core);
    state.trace = content.rules.parseTrace(state.trace, state.core);
    return state;
  }
  function enter(state: PrismSessionState, release: boolean): PrismSessionState {
    const rules = board(state.index, state.recipe).rules;
    state.core = rules.initialState(); state.trace = rules.initialTrace(); state.feedback = silent();
    if (release) state.core.paddles.forEach(paddle => { paddle.armed = false; });
    return state;
  }
  function initialState(): PrismSessionState {
    const state: PrismSessionState = { type: "prismSessionState", version: "1.0.0", mode: config.mode, profile: config.profile,
      ...(isBoard ? { layout: "board" as const } : {}),
      slots: [...slots], startAt: config.startAt, index: first, attempt: 1, actions: 0,
      core: null, trace: null, recipe: null, recent: [], feedback: silent() };
    return config.mode === "endless" ? state : enter(state, false);
  }
  function selectRoom(state: PrismSessionState, context: StepContext): void {
    const { room } = generatePrismEndlessRoom(state.index, state.recent, () => context.random.next());
    state.recipe = room.recipe; state.recent = [...state.recent, room.key].slice(-4);
  }
  function step(value: Readonly<PrismSessionState>, context: StepContext): PrismSessionState {
    const state = parseState(value), inputs = context.inputs.map(parsePrismInput);
    if (inputs.some(input => !slots.includes(input.playerId) || input.tick !== context.tick)
      || !distinct(inputs.map(input => input.playerId))) throw new TypeError("invalid-prism-session-inputs");
    if (!state.core) { selectRoom(state, context); enter(state, false); }
    const previousActions = state.actions;
    state.actions = (inputs.find(input => input.playerId === slots[0])?.buttons ?? 0) & 6;
    const rising = state.actions & ~previousActions;
    state.feedback = silent();
    if (state.core!.phase === "stage-complete" || state.core!.phase === "lost") {
      const next = state.core!.phase === "stage-complete" && !!(rising & 2) && state.index < last;
      const retry = state.core!.phase === "lost" && !!(rising & 4);
      if ((next || retry) && state.attempt < MAX_ATTEMPT) {
        state.attempt++;
        if (next) { state.index++; if (config.mode === "endless") selectRoom(state, context); }
        return enter(state, true);
      }
      return state;
    }
    const result = board(state.index, state.recipe).rules.step(state.core, state.trace,
      inputs.map(input => ({ slot: input.playerId, x: input.axes.x, y: input.axes.y, launch: !!(input.buttons & 1) })));
    state.core = result.state; state.trace = result.trace; state.feedback = projectPrismFeedback(result.events);
    return state;
  }
  function readBoard(rawState: unknown) {
    const state = parseState(rawState);
    return state.core ? { stage: structuredClone(board(state.index, state.recipe).stage), state: state.core, trace: state.trace! } : null;
  }
  function inspect(rawState: unknown) {
    const state = parseState(rawState), core = state.core;
    const complete = core?.phase === "stage-complete";
    const phase = !core ? "preparing" : complete ? state.index === last ? "finished" : "complete" : core.phase;
    const priorScore = config.mode === "endless"
      ? Math.min(state.index, 8) * (isBoard ? 2400 : 600) + Math.min(Math.max(state.index - 8, 0), 8) * (isBoard ? 2550 : 825)
        + Math.max(state.index - 16, 0) * (isBoard ? 2700 : 1050)
      : authored.slice(first, state.index).reduce((sum, stage) => sum + points(stage), 0);
    return { phase, boardId: core?.stageId ?? null, clears: state.index - first + (complete ? 1 : 0),
      score: priorScore + (core?.score ?? 0), attempt: state.attempt, bankHits: state.trace?.hits ?? 0 };
  }
  return { gameId: "prism-breaker", rulesVersion: isBoard ? "2.0.0" : "1.0.0", contentVersion: isBoard ? "2.0.0" : "1.0.0", initialState, parseState, step, readBoard, inspect } satisfies
    GameRules<PrismSessionState> & { readBoard: typeof readBoard; inspect: typeof inspect };
}
