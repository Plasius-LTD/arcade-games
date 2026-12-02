import { createGameRuntime, createRandom, type GameInput } from "@plasius/game-runtime";
import { createAuthority, createRoom, joinRoom, startRoom } from "@plasius/game-multiplayer";
import { describe, expect, it } from "vitest";
import { createPrismSessionRules, parsePrismInput, type PrismSessionOptions, type PrismSessionState } from "../src/games/prism/session.js";
import { completePrismChallenge } from "./helpers/prism-completion.js";
import { createPrismBankRules } from "../src/games/prism/banks.js";
import { readPrismEndlessRoom } from "../src/games/prism/endless.js";

const setup = (options: Partial<PrismSessionOptions> = {}, seed = 17) => {
  const config: PrismSessionOptions = { mode: "campaign", profile: "standard", slots: ["p1"], ...options };
  const rules = createPrismSessionRules(config);
  const runtime = createGameRuntime(rules, { seed, players: config.slots });
  return { rules, runtime };
};
type Session = ReturnType<typeof setup>;
const input = (tick: number, buttons = 0, playerId = "p1", x = 0, y = 0): GameInput => ({
  type: "gameInput", version: "1.0.0", tick, sequence: tick, playerId, axes: { x, y, z: 0 }, buttons,
});
const press = ({ runtime }: Session, buttons: number, playerId = "p1") => {
  expect(runtime.enqueue(parsePrismInput(input(runtime.snapshot().tick + 1, buttons, playerId)))).toBe("accepted");
  runtime.advance(1000 / 60);
};

// Structurally valid terminal fixtures exercise progression boundaries only.
// Real trajectory/completion evidence remains in the separate controlled suites.
function terminalFixture(session: Session, lost = false) {
  const checkpoint = session.runtime.checkpoint(), state = session.runtime.snapshot().state;
  const board = session.rules.readBoard(state)!;
  const core = state.core!;
  core.tick = Math.max(core.tick, 200); core.ball.velocity = [0, 0, 0];
  core.phase = lost ? "lost" : "stage-complete"; core.combo = 0;
  if (lost) { core.drains += core.lives; core.lives = 0; }
  else {
    core.health.forEach(h => { h.remaining = 0; });
    core.hits = board.stage.targets.reduce((sum, target) => sum + target.health, 0);
    core.score = board.stage.targets.reduce((sum, target) => sum + 100 + 25 * (target.health - 1), 0);
  }
  state.trace!.tick = core.tick; state.trace!.armed = false; state.trace!.banked = false;
  checkpoint.stateJson = JSON.stringify(state);
  session.runtime.restore(checkpoint);
}

describe("Prism sessions hosted by the released runtime", () => {
  it.each(["accessible", "standard", "expert"] as const)("completes an actual authored board with exact input/state parity in %s", profile => {
    const session = setup({ profile }), { rules, runtime } = session;
    const stage = rules.readBoard(runtime.snapshot().state)!.stage;
    const result = completePrismChallenge(stage, profile, ["p1"], -1, (_before, commands, after) => {
      const tick = runtime.snapshot().tick + 1;
      for (const command of commands) expect(runtime.enqueue(parsePrismInput(input(tick, command.launch ? 1 : 0, command.slot, command.x, command.y)))).toBe("accepted");
      runtime.advance(1000 / 60);
      expect(runtime.snapshot().state.core).toEqual(after);
    });
    expect(result.final.phase).toBe("stage-complete");
    expect(rules.inspect(runtime.snapshot().state)).toMatchObject({ phase: "complete", boardId: "pb-01", clears: 1, score: result.final.score });
    expect(runtime.snapshot().state.feedback.cue).toBe("level-clear");
    runtime.advance(1000 / 60);
    expect(runtime.snapshot().state.feedback).toEqual({ cue: null, messages: [] });
    expect(runtime.snapshot().state.core).toEqual(result.final);
  }, 120_000);

  it("uses the shared runtime's frame grouping, pause, pending commands and atomic checkpoint restore", () => {
    const a = setup(), b = setup();
    for (const tick of [1, 2, 3]) for (const session of [a, b]) session.runtime.enqueue(parsePrismInput(input(tick, tick === 1 ? 1 : 0, "p1", 0.5, -0.5)));
    a.runtime.advance(50); for (let i = 0; i < 3; i++) b.runtime.advance(1000 / 60);
    expect(a.runtime.checkpoint()).toEqual(b.runtime.checkpoint());
    a.runtime.enqueue(input(4, 0, "p1", -1)); const saved = a.runtime.checkpoint();
    a.runtime.advance(50); a.runtime.restore(JSON.stringify(saved)); b.runtime.restore(saved);
    a.runtime.advance(1000 / 60); b.runtime.advance(1000 / 60);
    expect(a.runtime.checkpoint()).toEqual(b.runtime.checkpoint());
    a.runtime.pause(); const paused = a.runtime.snapshot(); a.runtime.advance(10_000); expect(a.runtime.snapshot()).toEqual(paused);
    a.runtime.resume(); a.runtime.advance(1000 / 60);
    const state = a.runtime.snapshot().state; expect(state.core!.paddles[0]!.pressed).toBe(false);
    a.runtime.dispose(); expect(a.runtime.advance(1000).steps).toBe(0);
  });

  it.each(["campaign", "tutorial"] as const)("requires fresh explicit transitions across the full %s sequence and freezes its ending", mode => {
    const session = setup({ mode }), length = mode === "campaign" ? 30 : 6;
    let lastScore = 0;
    for (let index = 0; index < length; index++) {
      expect(session.runtime.snapshot().state.index).toBe(index);
      terminalFixture(session);
      const view = session.rules.inspect(session.runtime.snapshot().state);
      expect(view.clears).toBe(index + 1); expect(view.score).toBeGreaterThan(lastScore); lastScore = view.score;
      expect(view.phase).toBe(index === length - 1 ? "finished" : "complete");
      press(session, 0); press(session, 2);
      expect(session.runtime.snapshot().state.index).toBe(Math.min(index + 1, length - 1));
    }
    const final = session.runtime.snapshot().state;
    press(session, 0); press(session, 2); press(session, 4);
    expect(session.runtime.snapshot().state.core).toEqual(final.core);
    expect(session.rules.inspect(session.runtime.snapshot().state).score).toBe(lastScore);
  });

  it("binds co-op transitions to the leader, rejects held skipping and requires a released launch on new boards", () => {
    const session = setup({ slots: ["p2", "p1"] }); terminalFixture(session);
    press(session, 2, "p2"); expect(session.runtime.snapshot().state.index).toBe(0);
    press(session, 3); expect(session.runtime.snapshot().state.index).toBe(1);
    press(session, 3); expect(session.runtime.snapshot().state.core!.phase).toBe("ready");
    terminalFixture(session); press(session, 3); expect(session.runtime.snapshot().state.index).toBe(1);
    press(session, 0); press(session, 2); expect(session.runtime.snapshot().state.index).toBe(2);
    press(session, 0); press(session, 1); expect(session.runtime.snapshot().state.core!.phase).toBe("playing");
  });

  it("uses runtime entropy only for new endless rooms and restores the exact next selection", () => {
    const a = setup({ mode: "endless" }), b = setup({ mode: "endless" });
    expect(a.rules.readBoard(a.runtime.snapshot().state)).toBeNull();
    expect(a.rules.inspect(a.runtime.snapshot().state)).toMatchObject({ phase: "preparing", clears: 0, score: 0 });
    expect(a.runtime.checkpoint().randomState).toBe(17);
    press(a, 0); press(b, 0); expect(a.runtime.checkpoint()).toEqual(b.runtime.checkpoint());
    const initial = a.runtime.checkpoint(), room = a.runtime.snapshot().state.recipe;
    terminalFixture(a, true); press(a, 4);
    expect(a.runtime.snapshot().state.recipe).toEqual(room);
    expect(a.runtime.checkpoint().randomState).toBe(initial.randomState);
    expect(a.rules.inspect(a.runtime.snapshot().state).clears).toBe(0);
    a.runtime.restore(initial); b.runtime.restore(initial);
    for (let index = 0; index < 24; index++) {
      for (const session of [a, b]) { terminalFixture(session); press(session, 0); press(session, 2); }
      expect(a.runtime.checkpoint()).toEqual(b.runtime.checkpoint());
      const state = a.runtime.snapshot().state;
      expect(state.recipe!.round).toBe(index + 1); expect(state.recent.length).toBeLessThanOrEqual(4);
      expect(new Set(state.recent).size).toBe(state.recent.length);
      b.runtime.restore(JSON.parse(JSON.stringify(a.runtime.checkpoint())));
    }
    const c = setup({ mode: "endless" }, 999); press(c, 0);
    expect(c.runtime.checkpoint().randomState).not.toBe(initial.randomState);
  });

  it("strictly binds options, checkpoint structure and nested facts without accepting foreign progress", () => {
    for (const options of [{ mode: "unknown" }, { profile: "unknown" }, { slots: [] }, { slots: ["p1", "p1"] },
      { startAt: 0 }, { startAt: 31 }, { startAt: 1.5 }, { startAt: null }, { mode: "tutorial", startAt: 2 }, { extra: true }]) {
      expect(() => setup(options as Partial<PrismSessionOptions>)).toThrow();
    }
    const session = setup({ startAt: 3 }), original = session.runtime.snapshot().state;
    expect(session.rules.inspect(original).boardId).toBe("pb-03");
    for (const patch of [{ mode: "tutorial" }, { profile: "expert" }, { slots: ["p2"] }, { startAt: 1 },
      { index: 1 }, { index: 30 }, { attempt: 0 }, { actions: 1 }, { recent: ["bad"] }, { recipe: { round: 0, choice: 0 } },
      { core: null }, { trace: null }, { extra: true }, { version: "2.0.0" }, { feedback: { cue: "foreign", messages: [] } }]) {
      expect(() => session.rules.parseState({ ...original, ...patch })).toThrow();
    }
    const invalid = structuredClone(original); invalid.trace!.tick++;
    const checkpoint = session.runtime.checkpoint(); checkpoint.stateJson = JSON.stringify(invalid);
    expect(() => session.runtime.restore(checkpoint)).toThrow(); expect(session.runtime.snapshot().state).toEqual(original);
    const detached = session.rules.parseState(JSON.stringify(original)); detached.core!.health[0]!.remaining = 0;
    expect(session.runtime.snapshot().state).toEqual(original);
  });

  it("rejects undeclared game intentions before they can reach the runtime or authority", () => {
    for (const raw of [null, { ...input(1), score: 100 }, { ...input(1), buttons: 8 },
      { ...input(1), axes: { x: 0, y: 0, z: 1 } }, { ...input(1), axes: { x: NaN, y: 0, z: 0 } }]) expect(() => parsePrismInput(raw)).toThrow();
    const original = input(1, 7, "p1", 1, -1), parsed = parsePrismInput(original);
    original.axes.x = 0; expect(parsed.axes.x).toBe(1);
  });

  it("retries only lost boards, clears transient facts and never credits a failed attempt", () => {
    const session = setup({ startAt: 4 });
    press(session, 6); expect(session.runtime.snapshot().state.attempt).toBe(1);
    press(session, 1); press(session, 6); expect(session.runtime.snapshot().state.core!.phase).toBe("playing");
    terminalFixture(session, true); press(session, 4); // Retry was already held.
    expect(session.runtime.snapshot().state.attempt).toBe(1);
    press(session, 0); press(session, 4);
    expect(session.rules.inspect(session.runtime.snapshot().state)).toMatchObject({ phase: "ready", boardId: "pb-04", clears: 0, score: 0, attempt: 2, bankHits: 0 });
    expect(session.runtime.snapshot().state.feedback).toEqual({ cue: null, messages: [] });
    terminalFixture(session); const complete = session.rules.inspect(session.runtime.snapshot().state);
    press(session, 0); press(session, 4); expect(session.rules.inspect(session.runtime.snapshot().state)).toEqual(complete);
  });

  it("binds endless preparation, recipes and the recent sequence to the restored board", () => {
    const session = setup({ mode: "endless" }), empty = session.runtime.snapshot().state;
    for (const patch of [{ index: 1 }, { attempt: 2 }, { actions: 2 }, { recent: ["pe-banks-0-0"] },
      { feedback: { cue: "bounce", messages: [] } }]) expect(() => session.rules.parseState({ ...empty, ...patch })).toThrow();
    press(session, 0);
    const initial = session.runtime.snapshot().state;
    for (const patch of [{ recipe: null }, { index: 1 }, { recent: [] }, { recent: ["pe-gravity-2-0"] },
      { recipe: { ...initial.recipe, round: 1 } }]) expect(() => session.rules.parseState({ ...initial, ...patch })).toThrow();
    for (let i = 0; i < 5; i++) { terminalFixture(session); press(session, 0); press(session, 2); }
    const state = session.runtime.snapshot().state;
    for (const recent of [[...state.recent].reverse(), [...state.recent.slice(1), state.recent.at(-1)!],
      ["pe-banks-2-7", ...state.recent.slice(1)]]) expect(() => session.rules.parseState({ ...state, recent })).toThrow();
    const board = session.rules.readBoard(state)!; board.stage.targets.length = 0; board.state.health.length = 0; board.trace.hits = 99;
    expect(session.rules.readBoard(state)!.stage.targets.length).toBeGreaterThan(0);
    expect(session.runtime.snapshot().state).toEqual(state);
  });

  it("bounds the final endless room and attempt counter without wrapping or generating another room", () => {
    const session = setup({ mode: "endless" }), state = session.runtime.snapshot().state;
    const room = readPrismEndlessRoom({ type: "prismEndlessRecipe", version: "1.0.0", round: 1_000_000, choice: 0 });
    const bank = createPrismBankRules(room.stage, ["p1"], "standard");
    Object.assign(state, { index: 1_000_000, attempt: 0x7fffffff, recipe: room.recipe, core: bank.initialState(), trace: bank.initialTrace(),
      recent: Array.from({ length: 4 }, (_, i) => readPrismEndlessRoom({ ...room.recipe, round: 999_997 + i }).key) });
    const checkpoint = session.runtime.checkpoint(); checkpoint.stateJson = JSON.stringify(state); session.runtime.restore(checkpoint);
    terminalFixture(session, true); press(session, 4);
    expect(session.runtime.snapshot().state.attempt).toBe(0x7fffffff); expect(session.rules.inspect(session.runtime.snapshot().state).phase).toBe("lost");
    session.runtime.restore(checkpoint); terminalFixture(session); const final = session.runtime.snapshot().state;
    press(session, 2); expect(session.runtime.snapshot().state.core).toEqual(final.core);
    expect(session.runtime.checkpoint().randomState).toBe(checkpoint.randomState);
    expect(session.rules.inspect(final)).toMatchObject({ phase: "finished", clears: 1_000_001, score: 8 * 600 + 8 * 825 + (1_000_001 - 16) * 1050 });
  });

  it("rejects oversized or foreign nested checkpoints and invalid direct step contexts", () => {
    const session = setup(), state = session.runtime.snapshot().state;
    expect(() => createPrismSessionRules(null as unknown as PrismSessionOptions)).toThrow();
    expect(() => createPrismSessionRules([] as unknown as PrismSessionOptions)).toThrow();
    expect(() => session.rules.parseState(" ".repeat(96 * 1024 + 1))).toThrow();
    expect(() => session.rules.parseState({ ...state, core: { ...state.core, extra: true } })).toThrow();
    expect(() => session.rules.parseState({ ...state, feedback: { cue: null, messages: Array(7).fill({ key: "arcade.games.prism-breaker.feedback.contacts", values: { count: 1 }, announce: "off" }) } })).toThrow();
    for (const inputs of [[input(1, 0, "foreign")], [input(2)], [input(1), input(1)]]) {
      expect(() => session.rules.step(state, { tick: 1, deltaSeconds: 1 / 60, inputs, random: createRandom(17) })).toThrow("invalid-prism-session-inputs");
    }
    expect(session.runtime.snapshot().state).toEqual(state);
  });

  it("delegates authenticated slot admission and fencing to the released multiplayer authority", () => {
    let room = createRoom({ roomId: "prism-test", gameId: "prism-breaker", modeId: "co-op", rulesVersion: "1.0.0", contentVersion: "1.0.0",
      difficulty: "standard", assistance: [], visibility: "private", capacity: 2, minimumPlayers: 2, createdAt: 1000, expiresAt: 100_000 });
    for (const id of ["one", "two"]) room = joinRoom(room, { subject: `account-${id}`, connectionId: `connection-${id}`, alias: `pilot-${id}` },
      { type: "gameAdmission", version: "1.0.0", roomId: room.roomId, revision: room.revision, subject: `account-${id}`, allowed: true, expiresAt: 2000 },
      { revision: room.revision, epoch: room.epoch, now: 1001 }).room;
    room = startRoom(room, { revision: room.revision, epoch: room.epoch, now: 1001 }).room;
    const session = setup({ slots: room.members.map(member => member.playerId) }); let enabled = true;
    const authority = createAuthority({ room, lease: { roomId: room.roomId, epoch: room.epoch, expiresAt: 2000 }, runtime: session.runtime,
      clock: () => 1100, enabled: () => enabled, parseInput: parsePrismInput,
      projectState: ({ state }: { state: PrismSessionState }) => JSON.stringify(session.rules.inspect(state)),
    });
    const binding = { subject: "account-one", connectionId: "connection-one" };
    const frame = (intent: unknown) => ({ type: "gameClientFrame", version: "1.0.0", roomId: room.roomId, generation: 1, kind: "intent", intentJson: JSON.stringify(intent) });
    expect(authority.receive(binding, frame(input(1, 1, "p1"))).status).toBe("accepted");
    expect(authority.receive(binding, frame(input(1, 1, "p2"))).status).toBe("denied");
    expect(authority.receive(binding, frame({ ...input(2), score: 1000 })).status).toBe("invalid");
    expect(authority.advance(1000 / 60).status).toBe("advanced");
    expect(session.runtime.snapshot().state.core!.phase).toBe("playing");
    const projected = authority.snapshot(binding); expect(JSON.stringify(projected)).not.toContain("account-one");
    enabled = false; expect(authority.advance(1000 / 60).status).toBe("inactive");
    expect(session.runtime.status()).toBe("paused"); authority.dispose(); expect(session.runtime.status()).toBe("disposed");
  });
});
