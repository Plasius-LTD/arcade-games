import { createGameRuntime, type GameInput } from "@plasius/game-runtime";
import { classifyResultReplay, createAuthority, createRoom, joinRoom, leaveMember, projectRankingEntries, startRoom, transferAuthority, type GameRoom } from "@plasius/game-multiplayer";
import { describe, expect, it } from "vitest";
import { createPrismAuthorityResults } from "../src/games/prism/results.js";
import { createPrismSessionRules, parsePrismInput, type PrismSessionOptions } from "../src/games/prism/session.js";
import { createPrismBankRules } from "../src/games/prism/banks.js";
import { readPrismEndlessRoom } from "../src/games/prism/endless.js";
import { completePrismChallenge } from "./helpers/prism-completion.js";

function setup(options: Partial<PrismSessionOptions> = {}) {
  const config: PrismSessionOptions = { mode: "campaign", profile: "standard", slots: ["p1", "p2"], ...options };
  let room = createRoom({ roomId: "result-fixture", gameId: "prism-breaker", modeId: config.slots.length === 1 ? "solo" : "co-op",
    rulesVersion: "1.0.0", contentVersion: "1.0.0", difficulty: config.profile, assistance: [], visibility: "private",
    capacity: config.slots.length, minimumPlayers: config.slots.length, createdAt: 1000, expiresAt: 100_000 });
  for (let i = 1; i <= config.slots.length; i++) {
    room = joinRoom(room, { subject: `fixture-account-${i}`, connectionId: `fixture-connection-${i}`, alias: `pilot-${i}` },
      { type: "gameAdmission", version: "1.0.0", roomId: room.roomId, revision: room.revision, subject: `fixture-account-${i}`, allowed: true, expiresAt: 2000 },
      { revision: room.revision, epoch: room.epoch, now: 1001 }).room;
  }
  room = startRoom(room, { revision: room.revision, epoch: room.epoch, now: 1001 }).room;
  const rules = createPrismSessionRules(config), runtime = createGameRuntime(rules, { seed: 17, players: config.slots });
  const results = createPrismAuthorityResults(config, () => room);
  let enabled = true, eligible = true;
  const authority = createAuthority({ room, runtime, lease: { roomId: room.roomId, epoch: room.epoch, expiresAt: 20_000 },
    clock: () => 1100, enabled: () => enabled, parseInput: parsePrismInput,
    projectState: snapshot => JSON.stringify(rules.inspect(snapshot.state)), results: { ...results, eligible: () => eligible },
  });
  return { config, rules, runtime, results, authority, get room() { return room; },
    setRoom(next: GameRoom, deliver = true) { room = next; if (deliver) authority.updateRoom(next); },
    disable() { enabled = false; }, unrank() { eligible = false; },
  };
}
type Session = ReturnType<typeof setup>;
const frame = (room: GameRoom, intent: unknown) => ({ type: "gameClientFrame", version: "1.0.0", roomId: room.roomId,
  generation: 1, kind: "intent", intentJson: JSON.stringify(intent) });
const binding = (id: number) => ({ subject: `fixture-account-${id}`, connectionId: `fixture-connection-${id}` });

// Shape-valid terminal fixtures test adapter boundaries only. They are not
// earned history; the separate real trajectory below supplies completion proof.
function terminalFixture(session: Session, lost = false) {
  const snapshot = session.runtime.snapshot(), state = snapshot.state, board = session.rules.readBoard(state)!;
  const core = state.core!; core.tick = Math.max(200, core.tick); core.ball.velocity = [0, 0, 0]; core.combo = 0;
  core.phase = lost ? "lost" : "stage-complete";
  if (lost) { core.drains += core.lives; core.lives = 0; }
  else {
    core.health.forEach(health => { health.remaining = 0; });
    core.hits = board.stage.targets.reduce((sum, target) => sum + target.health, 0);
    core.score = board.stage.targets.reduce((sum, target) => sum + 75 + target.health * 25, 0);
  }
  state.trace!.tick = core.tick; state.trace!.armed = false; state.trace!.banked = false;
  const checkpoint = session.runtime.checkpoint(); checkpoint.tick = Math.max(snapshot.tick, core.tick);
  checkpoint.stateJson = JSON.stringify(state); session.runtime.restore(checkpoint);
}

describe("Prism authoritative terminal outcomes", () => {
  it("does not finalize preparation, ready play, active play or an inter-board summary", () => {
    const session = setup(); expect(session.results.evaluate(session.runtime.snapshot())).toBeNull();
    const intent: GameInput = { type: "gameInput", version: "1.0.0", tick: 1, sequence: 1, playerId: "p1", axes: { x: 0, y: 0, z: 0 }, buttons: 1 };
    expect(session.runtime.enqueue(intent)).toBe("accepted"); session.runtime.advance(1000 / 60);
    expect(session.results.evaluate(session.runtime.snapshot())).toBeNull();
    terminalFixture(session); expect(session.rules.inspect(session.runtime.snapshot().state).phase).toBe("complete");
    expect(session.results.evaluate(session.runtime.snapshot())).toBeNull(); expect(session.authority.finalize()).toBeNull();
    const endless = setup({ mode: "endless" }); expect(endless.results.evaluate(endless.runtime.snapshot())).toBeNull();
  });

  it("separates every starting challenge and endless metric without granting ranking permission", () => {
    const metrics = Array.from({ length: 30 }, (_, index) => setup({ startAt: index + 1 }).results.metric.id);
    expect(new Set(metrics).size).toBe(30); expect(metrics[0]).toBe("prism-campaign-01-points-v1");
    expect(metrics[29]).toBe("prism-campaign-30-points-v1");
    const endless = setup({ mode: "endless" }).results;
    expect(endless.metric).toEqual({ id: "prism-endless-points-v1", order: "descending" });
    expect(endless).not.toHaveProperty("eligible");
    expect(Object.isFrozen(endless.metric)).toBe(true);
  });

  it("derives shared terminal win and loss points and returns detached outcomes", () => {
    for (const lost of [false, true]) {
      const session = setup({ startAt: 30 }); terminalFixture(session, lost);
      const snapshot = session.runtime.snapshot(), expected = session.rules.inspect(snapshot.state).score;
      const result = session.results.evaluate(snapshot)!;
      expect(result).toEqual({ type: "gameOutcome", version: "1.0.0", players: ["p1", "p2"].map(playerId => ({ playerId, outcome: "finished", value: expected })) });
      const copy = structuredClone(result); result.players.length = 0; snapshot.state.core!.score = 99_999;
      expect(session.results.evaluate(session.runtime.snapshot())).toEqual(copy);
      expect(JSON.stringify(copy)).not.toMatch(/fixture-account|fixture-connection|pilot-/);
    }
    const solo = setup({ slots: ["p1"], startAt: 30 }); terminalFixture(solo);
    expect(solo.results.evaluate(solo.runtime.snapshot())!.players).toHaveLength(1);
  });

  it("keeps a configured session detached from later caller option mutation", () => {
    const session = setup({ startAt: 30 }); terminalFixture(session);
    session.config.startAt = 1; session.config.profile = "accessible"; (session.config.slots as string[]).push("foreign");
    expect(session.results.metric.id).toBe("prism-campaign-30-points-v1");
    expect(session.results.evaluate(session.runtime.snapshot())!.players).toHaveLength(2);
  });

  it("rejects tutorial ranking and missing, asynchronous or throwing committed-room ports", () => {
    const session = setup();
    expect(() => createPrismAuthorityResults({ ...session.config, mode: "tutorial" }, () => session.room)).toThrow("invalid-prism-results-options");
    expect(() => createPrismAuthorityResults(session.config, null as never)).toThrow("invalid-prism-results-options");
    for (const read of [() => null, () => Promise.resolve(session.room), () => { throw new Error("untrusted diagnostic"); }]) {
      expect(() => createPrismAuthorityResults(session.config, read)).toThrow("invalid-prism-result-room");
    }
  });

  it("rejects malformed snapshots, impossible tick order and client-authored score fields", () => {
    const session = setup({ startAt: 30 }); terminalFixture(session);
    const snapshot = session.runtime.snapshot();
    for (const tick of [-1, 0, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => session.results.evaluate({ ...snapshot, tick })).toThrow("invalid-prism-result-snapshot");
    }
    expect(() => session.results.evaluate(null as never)).toThrow("invalid-prism-result-snapshot");
    expect(() => session.results.evaluate({ ...snapshot, score: 9999 } as never)).toThrow("invalid-prism-result-snapshot");
    for (const state of [{ ...snapshot.state, score: 100_000 }, { ...snapshot.state, profile: "accessible" },
      { ...snapshot.state, slots: ["foreign"] }, { ...snapshot.state, version: "2.0.0" },
      { ...snapshot.state, core: { ...snapshot.state.core, score: 100_000 } }]) {
      expect(() => session.results.evaluate({ ...snapshot, state } as never)).toThrow();
    }
  });

  it("rejects foreign or changed room identity, epoch, versions, mode, profile, roster and assistance", () => {
    const patches = [{ roomId: "foreign-room" }, { epoch: 2 }, { gameId: "foreign-game" }, { rulesVersion: "2.0.0" },
      { contentVersion: "2.0.0" }, { modeId: "solo" }, { difficulty: "expert" }, { assistance: ["aiming"] },
      { capacity: 3 }, { minimumPlayers: 1 }, { state: "waiting" }];
    for (const patch of patches) {
      const session = setup({ startAt: 30 }); terminalFixture(session);
      session.setRoom({ ...session.room, ...patch } as GameRoom, false);
      expect(() => session.results.evaluate(session.runtime.snapshot()), JSON.stringify(patch)).toThrow("invalid-prism-result-room");
    }
    const session = setup({ startAt: 30 }); terminalFixture(session);
    const room = structuredClone(session.room); room.members[0]!.playerId = "p3"; session.setRoom(room, false);
    expect(() => session.results.evaluate(session.runtime.snapshot())).toThrow("invalid-prism-result-room");
  });

  it("evaluates the bounded final endless room without overflow or cumulative score fields", () => {
    const session = setup({ mode: "endless" }), state = session.runtime.snapshot().state;
    const room = readPrismEndlessRoom({ type: "prismEndlessRecipe", version: "1.0.0", round: 1_000_000, choice: 0 });
    const bank = createPrismBankRules(room.stage, ["p1", "p2"], "standard");
    Object.assign(state, { index: 1_000_000, attempt: 1_000_001, recipe: room.recipe, core: bank.initialState(), trace: bank.initialTrace(),
      recent: Array.from({ length: 4 }, (_, i) => readPrismEndlessRoom({ ...room.recipe, round: 999_997 + i }).key) });
    const checkpoint = session.runtime.checkpoint(); checkpoint.stateJson = JSON.stringify(state); session.runtime.restore(checkpoint);
    terminalFixture(session);
    expect(session.results.evaluate(session.runtime.snapshot())!.players).toEqual(["p1", "p2"].map(playerId => ({ playerId, outcome: "finished",
      value: 8 * 600 + 8 * 825 + (1_000_001 - 16) * 1050 })));
  });

  it("uses current committed departures and lets released authority withhold live ranking eligibility", () => {
    const session = setup({ startAt: 30 }); terminalFixture(session);
    session.setRoom(leaveMember(session.room, binding(2).subject, binding(2).connectionId,
      { revision: session.room.revision, epoch: session.room.epoch, now: 1050 }).room);
    session.unrank();
    const outcome = session.results.evaluate(session.runtime.snapshot())!;
    expect(outcome.players[1]).toEqual({ playerId: "p2", outcome: "forfeited" });
    const candidate = session.authority.finalize()!;
    expect(candidate.result.players[0]).toMatchObject({ outcome: "finished", rankingEligible: false });
    expect(candidate.result.players[1]).toEqual({ playerId: "p2", alias: "pilot-2", outcome: "forfeited", rankingEligible: false });
    expect(projectRankingEntries(candidate.result)).toEqual([]);
  });

  it("fails safely when the host's committed view is stale and authority has already observed a departure", () => {
    const session = setup({ startAt: 30 }); terminalFixture(session);
    const departed = leaveMember(session.room, binding(2).subject, binding(2).connectionId,
      { revision: session.room.revision, epoch: session.room.epoch, now: 1050 }).room;
    expect(session.authority.updateRoom(departed)).toBe(true);
    expect(session.authority.finalize()).toBeNull(); expect(session.authority.status().reason).toBe("projection");
  });

  it("cannot finalize revoked or fenced sessions, or accept client finalisation arguments", () => {
    const disabled = setup({ startAt: 30 }); terminalFixture(disabled); disabled.disable();
    expect(disabled.authority.finalize()).toBeNull(); expect(disabled.authority.status().reason).toBe("disabled");
    const fenced = setup({ startAt: 30 }); terminalFixture(fenced);
    const replacement = transferAuthority(fenced.room, { revision: fenced.room.revision, epoch: fenced.room.epoch, now: 1050 }).room;
    fenced.setRoom(replacement); expect(fenced.authority.finalize()).toBeNull(); expect(fenced.authority.status().reason).toBe("fenced");
    const session = setup({ startAt: 30 }); terminalFixture(session);
    expect((session.authority.finalize as (...values: unknown[]) => unknown)({ score: 9999 })).toBeNull();
  });

  it("derives one immutable co-op result from an actual final-board runtime trajectory", () => {
    const session = setup({ startAt: 30, profile: "expert" });
    const stage = session.rules.readBoard(session.runtime.snapshot().state)!.stage;
    const forged: GameInput & { score: number } = { type: "gameInput", version: "1.0.0", tick: 1, sequence: 1, playerId: "p1",
      axes: { x: 0, y: 0, z: 0 }, buttons: 1, score: 999999 };
    expect(session.authority.receive(binding(1), frame(session.room, forged)).status).toBe("invalid");
    const completed = completePrismChallenge(stage, "expert", ["p1", "p2"], -1, (_before, commands) => {
      const tick = session.runtime.snapshot().tick + 1;
      for (const command of commands) {
        const intent: GameInput = { type: "gameInput", version: "1.0.0", tick, sequence: tick, playerId: command.slot,
          axes: { x: command.x, y: command.y, z: 0 }, buttons: command.launch ? 1 : 0 };
        expect(session.authority.receive(binding(command.slot === "p1" ? 1 : 2), frame(session.room, intent)).status).toBe("accepted");
      }
      expect(session.authority.advance(1000 / 60).status).toBe("advanced");
    });
    expect(completed.final.phase).toBe("stage-complete");
    expect(session.runtime.snapshot().state.core).toEqual(completed.final);
    const candidate = session.authority.finalize()!;
    expect(candidate.result).toMatchObject({ status: "completed", gameId: "prism-breaker", modeId: "co-op", difficulty: "expert",
      rulesVersion: "1.0.0", contentVersion: "1.0.0", metric: { id: "prism-campaign-30-points-v1", order: "descending" }, finalTick: completed.ticks });
    expect(candidate.result.players).toEqual([1, 2].map(i => ({ playerId: `p${i}`, alias: `pilot-${i}`, outcome: "finished", value: completed.final.score, rankingEligible: true })));
    expect(session.runtime.status()).toBe("paused"); expect(session.authority.status().reason).toBe("result-prepared");
    const original = structuredClone(candidate); candidate.result.players.length = 0; candidate.expected.epoch++;
    expect(session.authority.finalize()).toEqual(original);
    expect(classifyResultReplay(null, original.result)).toBe("new");
    expect(classifyResultReplay(original.result, session.authority.finalize()!.result)).toBe("identical");
    expect(projectRankingEntries(original.result)).toHaveLength(2);
  }, 120_000);
});
