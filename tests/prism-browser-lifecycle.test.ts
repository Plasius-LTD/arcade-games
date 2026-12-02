import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGeneratedGameCuePlayer, type CreateGeneratedGameCuePlayerOptions, type GeneratedAudioContextLike, type GeneratedCueActivationResult, type GeneratedCueStatus, type GeneratedGameCueId } from "@plasius/game-audio-web";
import { createGameRuntime, type GameCheckpoint, type RuntimeOptions } from "@plasius/game-runtime";
import { createSaveSession, type RecoveryStore, type SaveSessionOptions, type SaveState, type StageOutcome } from "@plasius/game-runtime/saves";
import { createPrismSessionRules, type PrismSessionOptions, type PrismSessionState } from "../src/games/prism/session.js";
import { createPrismInputMapper } from "../src/games/prism/controls.js";

// Execute the development fixture's actual controller against in-memory ports.
// No real browser or GPU is driven here; native interaction is checked separately.
const html = readFileSync(new URL("./fixtures/prism-play.html", import.meta.url), "utf8");
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)![1]!.replace(/^import .*;$/gm, "");
const initial = (profile = "standard") => ({ profile, mode: "tutorial", attempt: 1, index: 0, feedback: { cue: null as GeneratedGameCueId | null, messages: [] },
  core: { stageId: "pt-01", phase: "ready", score: 0, lives: 4, paddles: [{ slot: "local", x: 0, y: 0 }] } });

function harness(defer = false, deferAudio = false, realPorts = false, recoveryOptions: {
  checkpoint?: GameCheckpoint | null; state?: SaveState; deferLoad?: boolean; deferStage?: boolean;
  constructThrows?: boolean; loadRejects?: boolean; stageRejects?: boolean; stageStatus?: StageOutcome["status"]; local?: RecoveryStore;
} = {}) {
  const ids = ["mode", "profile", "new", "resume", "pause", "announcement", "board", "score", "lives", "phase", "lesson", "diagnostics", "launch", "continue", "retry", "sound", "sound-status", "save", "restore", "save-status"];
  const elements = Object.fromEntries(ids.map(id => [id, { value: id === "mode" ? "tutorial" : "standard", textContent: "", disabled: false, onclick: () => {},
    attributes: new Map<string, string>(), setAttribute(key: string, value: string) { this.attributes.set(key, value); } }]));
  const canvas = { clientWidth: 960, focus() {} };
  const events = new Map<string, () => void>(), pending: (() => void)[] = [];
  let buttons = 0;
  const controls = { sample() { const sample = { pointer: null, direction: { x: 0, y: 0 }, buttons }; buttons = 0; return sample; }, clear() { buttons = 0; }, pulse(bits: number) { buttons |= bits; }, nudge() {}, disposed: false, dispose() { this.disposed = true; } };
  const engines: { state: ReturnType<typeof initial>; status(): string; pause(): void; resume(): void; dispose(): void; render(): void; audio(cue: GeneratedGameCueId | null): void; snapshot(): unknown; checkpoint(): GameCheckpoint; restore(value: GameCheckpoint): void }[] = [];
  const adapters: { destroyed: boolean; offers: number; offer(): void; flush(): Promise<void>; getSnapshot(): unknown; destroy(): void; unavailable(): void; resize(): void }[] = [];
  let starts = 0, disconnected = false;
  const activation = { isActive: false };
  const recovery = { options: [] as SaveSessionOptions[], databaseOptions: [] as unknown[], loads: 0, stages: [] as GameCheckpoint[], disposals: 0, databaseDisposals: 0,
    loadPending: [] as ((value: { status: SaveState; checkpoint: GameCheckpoint | null }) => void)[], stagePending: [] as ((value: StageOutcome) => void)[],
    async load() { this.loads++; if (recoveryOptions.loadRejects) throw new Error("private-storage-detail");
      return recoveryOptions.deferLoad ? new Promise<{ status: SaveState; checkpoint: GameCheckpoint | null }>(resolve => this.loadPending.push(resolve))
        : { status: recoveryOptions.state ?? "offline" as SaveState, checkpoint: recoveryOptions.checkpoint ?? null }; },
    async stage(checkpoint: GameCheckpoint) { this.stages.push(structuredClone(checkpoint)); if (recoveryOptions.stageRejects) throw new Error("private-storage-detail");
      return recoveryOptions.deferStage ? new Promise<StageOutcome>(resolve => this.stagePending.push(resolve)) : { status: recoveryOptions.stageStatus ?? "stored" as StageOutcome["status"] }; },
    dispose() { this.disposals++; },
  };
  const audioPending: { resolve(value: GeneratedCueActivationResult): void; reject(error: Error): void }[] = [];
  const audio = { options: [] as CreateGeneratedGameCuePlayerOptions[], activations: [] as boolean[], cues: [] as GeneratedGameCueId[], muted: true,
    stops: 0, disposals: 0, result: "played" as GeneratedCueStatus, throwPlay: false, throwStop: false, throwDispose: false,
    activate(active: boolean) { this.activations.push(active); return deferAudio ? new Promise<GeneratedCueActivationResult>((resolve, reject) => audioPending.push({ resolve, reject })) : Promise.resolve({ status: "ready", reasonCode: "ready" }); },
    play(cue: GeneratedGameCueId) { if (this.throwPlay) throw new Error("audio-provider-detail"); this.cues.push(cue); return { cueId: cue, status: this.result, reasonCode: "cue" }; },
    setMuted(muted: boolean) { this.muted = muted; },
    stopAll() { this.stops++; if (this.throwStop) throw new Error("stop-failed"); return 0; },
    async dispose() { this.disposals++; if (this.throwDispose) throw new Error("dispose-failed"); },
  };
  let actualRuntime: ReturnType<typeof createGameRuntime<PrismSessionState>> | undefined;
  const audioObservation = { contexts: 0, starts: 0, immediateStops: 0, resumes: 0, closes: 0 };
  const parameter = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const audioContext: GeneratedAudioContextLike = { state: "suspended", currentTime: 0, destination: {},
    createOscillator: () => ({ type: "sine", frequency: parameter(), onended: null, connect() {}, disconnect() {},
      start() { audioObservation.starts++; }, stop(when) { if (when === 0) audioObservation.immediateStops++; } }),
    createGain: () => ({ gain: parameter(), connect() {}, disconnect() {} }),
    async resume() { audioObservation.resumes++; this.state = "running"; }, async close() { audioObservation.closes++; this.state = "closed"; },
  };
  runInNewContext(script, {
    document: { getElementById: (id: string) => elements[id], querySelector: () => canvas, querySelectorAll: () => [] },
    window: { devicePixelRatio: 1, addEventListener: (name: string, callback: () => void) => events.set(name, callback) },
    AbortController, structuredClone,
    navigator: { userActivation: activation }, setTimeout, clearTimeout,
    createBrowserRecoveryStore: (options: unknown) => {
      recovery.databaseOptions.push(options); if (recoveryOptions.constructThrows) throw new Error("private-storage-detail");
      return { ...recoveryOptions.local, dispose() { recovery.databaseDisposals++; } };
    },
    createSaveSession: (options: SaveSessionOptions) => {
      recovery.options.push(options);
      return recoveryOptions.local ? createSaveSession({ ...options, identity: structuredClone(options.identity) }) : recovery;
    },
    createGeneratedGameCuePlayer: (options: CreateGeneratedGameCuePlayerOptions) => {
      audio.options.push(options);
      return realPorts ? createGeneratedGameCuePlayer({ ...options, contextFactory: () => { audioObservation.contexts++; return audioContext; } }) : audio;
    },
    ResizeObserver: class { observe() {} disconnect() { disconnected = true; } },
    createBrowserGameControls: () => controls,
    createPrismInputMapper: realPorts ? createPrismInputMapper : () => () => ({}),
    // Normalize VM-realm data at the test boundary; production uses one browser realm.
    createPrismSessionRules: (options: PrismSessionOptions) => realPorts ? createPrismSessionRules(structuredClone(options)) : ({
      gameId: "prism-breaker", rulesVersion: "1.0.0", contentVersion: "1.0.0",
      inspect: (state: ReturnType<typeof initial>) => ({ boardId: state.core.stageId, phase: state.core.phase, score: state.core.score, attempt: state.attempt }),
      readBoard: (state: ReturnType<typeof initial>) => ({ stage: { id: state.core.stageId }, state: state.core }),
    }),
    createGameRuntime: (_rules: unknown, options: { seed: number; players: string[]; ports: { render(snapshot: unknown): void; audio?(previous: unknown, current: unknown): void } }) => {
      if (realPorts) {
        actualRuntime = createGameRuntime(_rules as ReturnType<typeof createPrismSessionRules>, options as RuntimeOptions<PrismSessionState>);
        return actualRuntime;
      }
      let status = "running";
      const engine = { state: initial(), status: () => status, pause() { status = "paused"; }, resume() { status = "running"; },
        dispose() { status = "disposed"; }, snapshot() { return { tick: 0, state: structuredClone(this.state) }; },
        checkpoint(): GameCheckpoint { return { type: "gameCheckpoint", version: "1.0.0", gameId: "prism-breaker", rulesVersion: "1.0.0", contentVersion: "1.0.0",
          tick: 0, randomState: 17, players: [{ playerId: "local", sequence: 0 }], pending: [], stateJson: JSON.stringify(this.state) }; },
        restore(value: GameCheckpoint) { const state = JSON.parse(value.stateJson) as ReturnType<typeof initial>; if (!state.core) throw new Error("invalid-state"); this.state = state; },
        render() { options.ports.render(this.snapshot()); }, audio(cue: GeneratedGameCueId | null) { const before = this.snapshot(); this.state.feedback.cue = cue; options.ports.audio?.(before, this.snapshot()); } };
      engines.push(engine); return engine;
    },
    createBrowserGameLoop: (engine: typeof engines[number], options: { onSuspend(): void }) => ({
      start() { starts++; engine.resume(); }, stop() { engine.pause(); options.onSuspend(); }, dispose() { engine.pause(); },
    }),
    createPrismPresentation: () => ({ readMeshes: () => [], project: (state: unknown) => state }),
    createGameSceneAdapter: (options: { signal: AbortSignal; onUnavailable(): void }) => {
      const adapter = { destroyed: false, offers: 0, offer() { this.offers++; }, async flush() {}, getSnapshot: () => ({}), resize() {},
        destroy() { this.destroyed = true; }, unavailable: options.onUnavailable };
      options.signal.addEventListener("abort", () => { adapter.destroy(); options.onUnavailable(); }, { once: true });
      adapters.push(adapter);
      return defer ? new Promise(resolve => pending.push(() => resolve(adapter))) : Promise.resolve(adapter);
    },
  });
  return { elements, engines, adapters, pending, controls, events, audio, audioPending, activation, audioObservation, audioContext, recovery,
    actualRuntime: () => actualRuntime!, starts: () => starts, disconnected: () => disconnected };
}
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

describe("private local checkpoint recovery", () => {
  it("opens only the development slot, loads once and never writes on startup, play or a new session", async () => {
    const page = harness(); await settle();
    expect(page.recovery.databaseOptions).toEqual([{ databaseName: "plasius-prism-development-v1", timeoutMs: 2000 }]);
    expect(page.recovery.options[0]).toMatchObject({ scope: "private-prism-playtest-v1", timeoutMs: 2000,
      identity: { gameId: "prism-breaker", rulesVersion: "1.0.0", contentVersion: "1.0.0" } });
    expect(page.recovery.loads).toBe(1); expect(page.elements.save!.disabled).toBe(false); expect(page.elements.restore!.disabled).toBe(true);
    page.elements.resume!.onclick(); page.elements.pause!.onclick(); page.elements.new!.onclick(); await settle();
    expect(page.recovery.stages).toEqual([]); expect(page.recovery.loads).toBe(1);
    await expect(page.recovery.options[0]!.cloud.read({ scope: "private-prism-playtest-v1", gameId: "prism-breaker" }, new AbortController().signal)).rejects.toThrow();
  });

  it("acknowledges only committed saves and retains that checkpoint across new sessions", async () => {
    const page = harness(false, false, false, { deferStage: true }); await settle();
    page.engines[0]!.state.core.score = 200;
    page.elements.save!.onclick(); page.elements.save!.onclick();
    expect(page.recovery.stages).toHaveLength(1); expect(page.elements.save!.disabled).toBe(true); expect(page.elements.restore!.disabled).toBe(true);
    expect(page.elements["save-status"]!.textContent).not.toContain("Checkpoint saved");
    page.elements.new!.onclick(); page.elements.restore!.onclick(); await settle();
    expect(page.engines.at(-1)!.state.core.score).toBe(0);
    page.recovery.stagePending[0]!({ status: "stored" }); await settle();
    expect(page.elements["save-status"]!.textContent).toBe("Checkpoint saved on this browser.");
    page.elements.new!.onclick(); await settle();
    expect(page.recovery.stages).toHaveLength(1); expect(page.elements.restore!.disabled).toBe(false);
    page.elements.restore!.onclick(); await settle();
    expect(page.engines.at(-1)!.state.core.score).toBe(200); expect(page.engines.at(-1)!.status()).toBe("paused");
    expect(page.starts()).toBe(0);
  });

  it.each(["incompatible", "invalid-data", "conflict", "unavailable"] as const)("preserves %s records and permits unsaved visual play", async state => {
    const page = harness(false, false, false, { state }); await settle();
    expect(page.elements.save!.disabled).toBe(true); expect(page.elements.restore!.disabled).toBe(true);
    expect(page.elements["save-status"]!.textContent).toBe("Saved checkpoint unavailable. It has been preserved; you can play without saving.");
    page.elements.resume!.onclick(); expect(page.engines[0]!.status()).toBe("running");
    page.elements.save!.onclick(); page.elements.restore!.onclick(); await settle(); expect(page.recovery.stages).toEqual([]);
  });

  it.each(["conflict", "invalid", "unavailable", "not-ready", "disposed", "superseded"] as const)("does not acknowledge or overwrite after a %s write", async stageStatus => {
    const page = harness(false, false, false, { stageStatus }); await settle(); page.elements.save!.onclick(); await settle();
    expect(page.elements["save-status"]!.textContent).toBe("Saved checkpoint unavailable. It has been preserved; you can play without saving.");
    expect(page.elements.save!.disabled).toBe(true); expect(page.elements.restore!.disabled).toBe(true);
    page.elements.resume!.onclick(); expect(page.engines[0]!.status()).toBe("running");
  });

  it.each(["constructThrows", "loadRejects", "stageRejects"] as const)("isolates %s without provider details or retries", async failure => {
    const page = harness(false, false, false, { [failure]: true }); await settle();
    if (failure === "stageRejects") { page.elements.save!.onclick(); await settle(); }
    expect(page.elements["save-status"]!.textContent).not.toContain("private-storage-detail");
    expect(page.elements.save!.disabled).toBe(true); page.elements.resume!.onclick(); expect(page.engines[0]!.status()).toBe("running");
    expect(page.recovery.loads).toBeLessThanOrEqual(1);
  });

  it("ignores delayed load and save results after disposing both recovery resources", async () => {
    for (const pending of ["deferLoad", "deferStage"] as const) {
      const page = harness(false, false, false, { [pending]: true }); await settle();
      if (pending === "deferStage") page.elements.save!.onclick();
      page.events.get("pagehide")!(); const status = page.elements["save-status"]!.textContent;
      if (pending === "deferLoad") page.recovery.loadPending[0]!({ status: "offline", checkpoint: null });
      else page.recovery.stagePending[0]!({ status: "stored" });
      await settle(); expect(page.elements["save-status"]!.textContent).toBe(status);
      expect(page.recovery.disposals).toBe(1); expect(page.recovery.databaseDisposals).toBe(1);
      expect(page.starts()).toBe(0);
    }
  });

  it("rejects an invalid restored game before destroying the current run or overwriting its record", async () => {
    const engine = createGameRuntime(createPrismSessionRules({ mode: "tutorial", profile: "standard", slots: ["local"] }), { seed: 17, players: ["local"] });
    const checkpoint = engine.checkpoint(); const state = JSON.parse(checkpoint.stateJson) as Record<string, unknown>; delete state.core;
    checkpoint.stateJson = JSON.stringify(state); engine.dispose();
    const page = harness(false, false, true, { checkpoint }); await settle(); const current = page.actualRuntime(); page.elements.resume!.onclick();
    page.elements.restore!.onclick(); await settle();
    expect(page.actualRuntime().status()).toBe("disposed"); // The invalid replacement is disposed, not the existing engine.
    expect(current.status()).toBe("running"); expect(page.adapters[0]!.destroyed).toBe(false);
    expect(page.elements.save!.disabled).toBe(true); expect(page.recovery.stages).toEqual([]);
  });

  it("restores an actual saved campaign checkpoint through released save/runtime contracts, paused and silent", async () => {
    let record: { revision: number; value: unknown } | null = null;
    const local: RecoveryStore = {
      async read() { return structuredClone(record); },
      async write(_key, expected, value) { if (expected !== (record?.revision ?? null)) return { status: "conflict" }; record = { revision: (record?.revision ?? 0) + 1, value: structuredClone(value) }; return { status: "written", revision: record.revision }; },
    };
    const rules = createPrismSessionRules({ mode: "campaign", profile: "expert", slots: ["local"] });
    const engine = createGameRuntime(rules, { seed: 37, players: ["local"] });
    expect(engine.enqueue({ type: "gameInput", version: "1.0.0", tick: 1, sequence: 1, playerId: "local", axes: { x: 0, y: 0, z: 0 }, buttons: 1 })).toBe("accepted");
    engine.advance(50); engine.pause();
    const checkpoint = engine.checkpoint(); engine.dispose();
    const saved = createSaveSession({ scope: "private-prism-playtest-v1", identity: { gameId: rules.gameId, rulesVersion: rules.rulesVersion, contentVersion: rules.contentVersion }, local,
      cloud: { async read() { throw new Error("offline"); }, async write() { throw new Error("offline"); } } });
    await saved.load(); expect(await saved.stage(checkpoint)).toEqual({ status: "stored" }); saved.dispose();
    const page = harness(false, false, true, { local }); await settle(); const previous = page.actualRuntime();
    expect(page.elements.restore!.disabled).toBe(false); page.elements.restore!.onclick(); await settle();
    expect(previous.status()).toBe("disposed"); expect(page.actualRuntime().checkpoint()).toEqual(checkpoint);
    expect(page.actualRuntime().status()).toBe("paused"); expect(page.elements.mode!.value).toBe("campaign"); expect(page.elements.profile!.value).toBe("expert");
    expect(page.elements.announcement!.textContent).toBe("Chamber ready. Choose Resume to continue.");
    expect(page.starts()).toBe(0); expect(page.audioObservation.starts).toBe(0);
    page.events.get("pagehide")!();
  });

  it("keeps the first tab's stored checkpoint when another tab saves against its stale revision", async () => {
    let record: { revision: number; value: unknown } | null = null;
    const local: RecoveryStore = {
      async read() { return structuredClone(record); },
      async write(_key, expected, value) { if (expected !== (record?.revision ?? null)) return { status: "conflict" }; record = { revision: (record?.revision ?? 0) + 1, value: structuredClone(value) }; return { status: "written", revision: record.revision }; },
    };
    const first = harness(false, false, true, { local }), second = harness(false, false, true, { local }); await settle();
    first.elements.save!.onclick(); await settle(); const committed = structuredClone(record);
    second.elements.save!.onclick(); await settle();
    expect(record).toEqual(committed); expect(second.elements.save!.disabled).toBe(true);
    expect(second.elements["save-status"]!.textContent).toBe("Saved checkpoint unavailable. It has been preserved; you can play without saving.");
    first.events.get("pagehide")!(); second.events.get("pagehide")!();
  });

  it.each([{ type: "gameRecoveryJournal", version: "9.0.0", scope: "private-prism-playtest-v1", gameId: "prism-breaker" }, { invalid: true }])(
    "preserves future or corrupt recovery evidence through the real save contract", async value => {
      let writes = 0;
      const local: RecoveryStore = { async read() { return { revision: 1, value: structuredClone(value) }; }, async write() { writes++; return { status: "conflict" }; } };
      const page = harness(false, false, true, { local }); await settle();
      expect(page.elements.save!.disabled).toBe(true); expect(page.elements.restore!.disabled).toBe(true);
      page.elements.new!.onclick(); page.elements.save!.onclick(); await settle(); expect(writes).toBe(0);
      page.events.get("pagehide")!();
    });
});

describe("private browser scene handover", () => {
  it("keeps Resume available when disposing the previous board reports its cancellation", async () => {
    const page = harness(); await settle();
    expect(page.elements.resume!.disabled).toBe(false);
    const engine = page.engines[0]!; engine.resume();
    engine.state = { ...initial(), attempt: 2, index: 1, core: { ...initial().core, stageId: "pt-02" } };
    engine.render(); await settle();
    expect(page.adapters[0]!.destroyed).toBe(true);
    expect(page.adapters[1]!.destroyed).toBe(false);
    expect(page.elements.resume!.disabled).toBe(false);
    expect(page.elements.announcement!.textContent).toBe("Chamber ready. Choose Resume, then Launch.");
    expect(engine.status()).toBe("paused"); expect(page.starts()).toBe(0);
  });

  it("cannot attach or resume an old scene when rapid new sessions resolve out of order", async () => {
    const page = harness(true);
    page.elements.new!.onclick(); page.elements.new!.onclick();
    page.pending[2]!(); await settle(); page.pending[0]!(); page.pending[1]!(); await settle();
    expect(page.adapters.map(adapter => adapter.destroyed)).toEqual([true, true, false]);
    expect(page.adapters.map(adapter => adapter.offers)).toEqual([0, 0, 1]);
    expect(page.engines.map(engine => engine.status())).toEqual(["disposed", "disposed", "paused"]);
    expect(page.elements.resume!.disabled).toBe(false); expect(page.starts()).toBe(0);
    page.adapters[0]!.unavailable();
    expect(page.elements.resume!.disabled).toBe(false);
  });

  it("disposes pending work and listeners on page teardown", async () => {
    const page = harness(true), announcement = page.elements.announcement!.textContent;
    page.events.get("pagehide")!(); page.pending[0]!(); await settle();
    expect(page.controls.disposed).toBe(true); expect(page.disconnected()).toBe(true);
    expect(page.engines[0]!.status()).toBe("disposed"); expect(page.adapters[0]!.destroyed).toBe(true);
    expect(page.adapters[0]!.offers).toBe(0); expect(page.starts()).toBe(0);
    expect(page.elements.announcement!.textContent).toBe(announcement);
  });

  it("stops current play on presentation failure without automatically retrying", async () => {
    const page = harness(); await settle(); page.elements.resume!.onclick();
    page.adapters[0]!.unavailable(); await settle();
    expect(page.engines[0]!.status()).toBe("paused"); expect(page.adapters[0]!.destroyed).toBe(true);
    expect(page.elements.resume!.disabled).toBe(true); expect(page.starts()).toBe(1);
    expect(page.elements.announcement!.textContent).toContain("could not continue");
  });
});

describe("private browser generated sound", () => {
  afterEach(() => vi.useRealTimers());

  it("starts silently and requires a real activation before enabling bounded generated cues", async () => {
    const page = harness(); await settle();
    expect(page.audio.options).toEqual([{ featureEnabled: true, muted: true, maximumVoices: 4, volume: 0.2 }]);
    expect(page.elements.sound!.attributes.get("aria-pressed")).toBe("false");
    page.engines[0]!.audio("bounce"); page.elements.sound!.onclick(); await settle();
    expect(page.audio.activations).toEqual([]); expect(page.audio.cues).toEqual([]);
    page.activation.isActive = true; page.elements.sound!.onclick(); await settle();
    expect(page.audio.activations).toEqual([true]); expect(page.audio.muted).toBe(false);
    expect(page.elements.sound!.attributes.get("aria-pressed")).toBe("true");
    expect(page.elements["sound-status"]!.textContent).toBe("Sound on.");
  });

  it("routes every current-step cue, including repeated catch-up contacts, without replaying rendered feedback", async () => {
    const page = harness(); await settle(); page.activation.isActive = true; page.elements.sound!.onclick(); await settle();
    const engine = page.engines[0]!;
    engine.state.feedback.cue = "life-loss"; engine.render(); engine.render();
    expect(page.audio.cues).toEqual([]);
    for (const cue of ["bounce", "bounce", null, "brick", "level-clear"] as const) engine.audio(cue);
    expect(page.audio.cues).toEqual(["bounce", "bounce", "brick", "level-clear"]);
    engine.render(); expect(page.audio.cues).toHaveLength(4);
    page.elements.sound!.onclick(); engine.audio("bounce");
    expect(page.audio.muted).toBe(true); expect(page.audio.cues).toHaveLength(4);
  });

  it("keeps a newer mute when delayed activation succeeds and ignores callbacks after teardown", async () => {
    const page = harness(false, true); await settle(); page.activation.isActive = true;
    page.elements.sound!.onclick(); page.engines[0]!.audio("bounce");
    page.elements.sound!.onclick(); page.audioPending[0]!.resolve({ status: "ready", reasonCode: "ready" }); await settle();
    expect(page.audio.cues).toEqual([]); expect(page.audio.muted).toBe(true);
    expect(page.elements.sound!.attributes.get("aria-pressed")).toBe("false");
    page.elements.sound!.onclick(); page.events.get("pagehide")!();
    const status = page.elements["sound-status"]!.textContent;
    page.audioPending[1]!.resolve({ status: "ready", reasonCode: "ready" }); await settle();
    page.elements.sound!.onclick(); page.engines[0]!.audio("brick");
    expect(page.audio.disposals).toBe(1); expect(page.audio.cues).toEqual([]);
    expect(page.elements["sound-status"]!.textContent).toBe(status); expect(page.audio.activations).toHaveLength(2);
  });

  it.each(["unavailable", "waiting-for-user-activation", "disabled", "muted", "disposed", "rejected"])("keeps visual play available after %s activation", async status => {
    const page = harness(false, true); await settle(); page.activation.isActive = true;
    page.elements.sound!.onclick();
    if (status === "rejected") page.audioPending[0]!.reject(new Error("private-provider-detail"));
    else page.audioPending[0]!.resolve({ status: status as GeneratedCueActivationResult["status"], reasonCode: "private-provider-detail" });
    await settle(); page.elements.resume!.onclick(); await settle();
    expect(page.audio.muted).toBe(true); expect(page.elements["sound-status"]!.textContent).toBe("Sound unavailable. Visual play continues.");
    expect(page.engines[0]!.status()).toBe("running"); expect(page.adapters[0]!.destroyed).toBe(false);
    expect(page.audio.activations).toHaveLength(1);
  });

  it("bounds a stalled activation without starting overlapping browser requests", async () => {
    vi.useFakeTimers(); const page = harness(false, true); await Promise.resolve(); await Promise.resolve();
    page.activation.isActive = true; page.elements.sound!.onclick();
    await vi.advanceTimersByTimeAsync(2000);
    expect(page.audio.muted).toBe(true); expect(page.elements["sound-status"]!.textContent).toBe("Sound unavailable. Visual play continues.");
    page.elements.sound!.onclick(); expect(page.audio.activations).toHaveLength(1);
    page.audioPending[0]!.resolve({ status: "ready", reasonCode: "ready" }); await Promise.resolve(); await Promise.resolve();
    expect(page.elements.sound!.attributes.get("aria-pressed")).toBe("false");
    page.events.get("pagehide")!(); expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["unavailable", "waiting-for-user-activation", "muted", "disabled", "disposed", "throws"])("isolates %s cue failure from the running game", async result => {
    const page = harness(); await settle(); page.activation.isActive = true; page.elements.sound!.onclick(); await settle();
    page.elements.resume!.onclick(); await settle();
    if (result === "throws") page.audio.throwPlay = true; else page.audio.result = result as GeneratedCueStatus;
    expect(() => page.engines[0]!.audio("brick")).not.toThrow();
    expect(page.audio.muted).toBe(true); expect(page.engines[0]!.status()).toBe("running");
    expect(page.elements["sound-status"]!.textContent).toBe("Sound unavailable. Visual play continues.");
  });

  it("allows the shared voice limit to drop a cue without disabling sound", async () => {
    const page = harness(); await settle(); page.activation.isActive = true; page.elements.sound!.onclick(); await settle();
    page.audio.result = "dropped-limit"; page.engines[0]!.audio("bounce");
    expect(page.audio.muted).toBe(false); expect(page.elements["sound-status"]!.textContent).toBe("Sound on.");
  });

  it("stops voices at each lifecycle boundary, preserves preference and reactivates explicitly on Resume", async () => {
    const page = harness(); await settle(); page.activation.isActive = true; page.elements.sound!.onclick(); await settle();
    let stops = page.audio.stops;
    page.elements.pause!.onclick(); expect(page.audio.stops).toBeGreaterThan(stops); stops = page.audio.stops;
    page.elements.resume!.onclick(); await settle(); expect(page.audio.activations).toEqual([true, true]);
    page.engines[0]!.state.core.stageId = "pt-02"; page.engines[0]!.render(); await settle();
    expect(page.audio.stops).toBeGreaterThan(stops); stops = page.audio.stops;
    page.elements.new!.onclick(); await settle();
    expect(page.audio.stops).toBeGreaterThan(stops); stops = page.audio.stops;
    expect(page.audio.options).toHaveLength(1); expect(page.audio.muted).toBe(false);
    page.adapters.at(-1)!.unavailable(); expect(page.audio.stops).toBeGreaterThan(stops);
    page.engines.at(-1)!.audio("bounce"); expect(page.audio.cues).toEqual([]);
    page.events.get("pagehide")!(); await settle(); expect(page.audio.disposals).toBe(1);
  });

  it("preserves cleanup and suspension even when an audio backend fails while stopping", async () => {
    const page = harness(); await settle(); page.audio.throwStop = page.audio.throwDispose = true;
    expect(() => page.elements.pause!.onclick()).not.toThrow(); expect(page.engines[0]!.status()).toBe("paused");
    expect(() => page.events.get("pagehide")!()).not.toThrow(); await settle();
    expect(page.controls.disposed).toBe(true); expect(page.adapters[0]!.destroyed).toBe(true);
  });

  it("plays an actual launch through released runtime and generated audio ports, without render or restore replay", async () => {
    const page = harness(false, false, true); await settle();
    expect(page.audioObservation.contexts).toBe(0);
    page.activation.isActive = true; page.elements.sound!.onclick(); await settle();
    page.elements.resume!.onclick(); await settle(); page.elements.launch!.onclick();
    const runtime = page.actualRuntime();
    expect(runtime.advance(50).steps).toBe(3);
    expect(runtime.snapshot().state.core!.phase).toBe("playing");
    expect(runtime.snapshot().state.feedback.cue).toBeNull();
    expect(page.audioObservation.starts).toBe(1);
    page.elements.pause!.onclick(); expect(page.audioObservation.immediateStops).toBe(1);
    page.elements.new!.onclick(); await settle(); page.elements.resume!.onclick(); await settle(); page.elements.launch!.onclick();
    const next = page.actualRuntime(); next.advance(1000 / 60);
    expect(next.snapshot().state.feedback.cue).toBe("bounce");
    const saved = next.checkpoint(); next.restore(saved); next.advance(0); next.advance(0);
    expect(page.audioObservation.starts).toBe(2); expect(page.audioObservation.contexts).toBe(1);
    page.audioContext.state = "interrupted"; page.elements.pause!.onclick(); page.elements.resume!.onclick(); await settle();
    expect(page.audioObservation.resumes).toBe(2); expect(page.audioContext.state).toBe("running");
    page.events.get("pagehide")!(); await settle();
    expect(page.audioObservation.closes).toBe(1); expect(page.audioContext.state).toBe("closed");
  });
});
