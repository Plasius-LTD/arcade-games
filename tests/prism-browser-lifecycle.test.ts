import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGeneratedGameCuePlayer, type CreateGeneratedGameCuePlayerOptions, type GeneratedAudioContextLike, type GeneratedCueActivationResult, type GeneratedCueStatus, type GeneratedGameCueId } from "@plasius/game-audio-web";
import { createGameRuntime, type GameCheckpoint, type RuntimeOptions } from "@plasius/game-runtime";
import { createSaveSession, type RecoveryStore, type SaveSessionOptions, type SaveState, type StageOutcome } from "@plasius/game-runtime/saves";
import { createPrismSessionRules, type PrismSessionOptions, type PrismSessionState } from "../src/games/prism/session.js";
import { createPrismInputMapper } from "../src/games/prism/controls.js";
import { readPrismBoardLesson, readPrismBoardTitle } from "../src/games/prism/board.js";
import { prismBoardPointerRange } from "../src/games/prism/board-viewport.js";
import { readPrismRecoveryIdentity } from "../src/games/prism/review.js";
import { GAME_SCENE_LIMITS } from "@plasius/gpu-shared/game-scene";

// Execute the development fixture's actual controller against in-memory ports.
// No real browser or GPU is driven here; native interaction is checked separately.
const html = readFileSync(new URL("./fixtures/prism-play.html", import.meta.url), "utf8");
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)![1]!.replace(/^import .*;$/gm, "");
const initial = (profile = "standard") => ({ profile, mode: "tutorial", attempt: 1, index: 0, feedback: { cue: null as GeneratedGameCueId | null, messages: [] },
  core: { stageId: "pt-01", phase: "ready", score: 0, lives: 4, paddles: [{ slot: "local", x: 0, y: 0 }] } });

function harness(defer = false, deferAudio = false, realPorts = false, recoveryOptions: {
  checkpoint?: GameCheckpoint | null; state?: SaveState; deferLoad?: boolean; deferStage?: boolean; reviewDataset?: Record<string, string>;
  constructThrows?: boolean; loadRejects?: boolean; stageRejects?: boolean; stageStatus?: StageOutcome["status"]; local?: RecoveryStore;
} = {}, viewport = { width: 960, height: 540, ratio: 1 }) {
  const ids = ["app", "gallery", "stage", "play", "learn", "endless", "menu", "back", "saved-game", "prompt", "problem", "mode", "profile", "new", "resume", "pause", "announcement", "board", "score", "lives", "phase", "lesson", "diagnostics", "launch", "continue", "retry", "sound", "sound-status", "save", "restore", "save-status", "tilt-enable", "tilt-centre", "tilt-off", "tilt-status"];
  const focus = { activeElement: null as unknown };
  const elements = Object.fromEntries(ids.map(id => [id, { value: id === "mode" ? "tutorial" : "standard", textContent: "", disabled: false, onclick: () => {},
    hidden: false, inert: false, open: false, dataset: {} as Record<string, string>, oncancel: (_event: { preventDefault(): void }) => {},
    showModal() { this.open = true; }, close() { this.open = false; }, focus: vi.fn(function (this: unknown) { focus.activeElement = this; }),
    attributes: new Map<string, string>(), setAttribute(key: string, value: string) { this.attributes.set(key, value); } }]));
  const canvas = { clientWidth: viewport.width, clientHeight: viewport.height, focus: vi.fn() };
  const sceneSizes: { width: number; height: number }[] = [], sceneAspects: number[] = [];
  const events = new Map<string, () => void>(), pending: (() => void)[] = [];
  let buttons = 0, gestures = false;
  const controls = { pointer: null as { x: number; y: number } | null, tap: false,
    sample() { const sample = { pointer: this.pointer, direction: { x: 0, y: 0 }, buttons,
      ...(gestures ? { gesture: { tap: this.tap, swipe: null } } : {}) }; buttons = 0; this.tap = false; return sample; },
    clear() { buttons = 0; this.tap = false; this.pointer = null; }, pulse(bits: number) { buttons |= bits; }, nudge() {}, disposed: false, dispose() { this.disposed = true; } };
  const tilt = { state: "disabled", enables: 0, disables: 0, disposals: 0, centres: 0, hasReading: false,
    value: { x: 0, y: 0, rotation: 0 },
    pending: [] as { resolve(value: string): void; reject(reason: Error): void }[],
    enable() { this.enables++; this.state = "requesting"; return new Promise<string>((resolve, reject) => this.pending.push({ resolve, reject })); },
    grant(result = "granted") { this.state = result === "granted" ? "calibrating" : result === "cancelled" ? "disabled" : result; this.pending.shift()!.resolve(result); },
    calibrate() { this.centres++; if (!this.hasReading || !["calibrating", "ready"].includes(this.state)) return false; this.state = "ready"; return true; },
    sample() { return this.state === "ready" ? { ...this.value } : null; },
    disable() { this.disables++; this.state = "disabled"; this.hasReading = false; },
    dispose() { this.disposals++; this.state = "disposed"; },
  };
  const visibility = { visibilityState: "visible" };
  let suspend: (reason: string) => void = () => {};
  const engines: { state: ReturnType<typeof initial>; status(): string; pause(): void; resume(): void; dispose(): void; render(): void; sample(): unknown; audio(cue: GeneratedGameCueId | null): void; snapshot(): unknown; checkpoint(): GameCheckpoint; restore(value: GameCheckpoint): void }[] = [];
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
    document: { documentElement: { dataset: recoveryOptions.reviewDataset }, get visibilityState() { return visibility.visibilityState; }, get activeElement() { return focus.activeElement; }, getElementById: (id: string) => elements[id], querySelector: () => canvas, querySelectorAll: () => [],
      addEventListener: (name: string, callback: () => void) => events.set(`document:${name}`, callback),
      removeEventListener: (name: string) => events.delete(`document:${name}`) },
    window: { devicePixelRatio: viewport.ratio, addEventListener: (name: string, callback: () => void) => events.set(name, callback),
      removeEventListener: (name: string) => events.delete(name) },
    AbortController, structuredClone, GAME_SCENE_LIMITS,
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
    createBrowserGameControls: (_surface: unknown, options?: { gestures?: boolean }) => { gestures = options?.gestures === true; return controls; },
    createBrowserGameTilt: () => tilt,
    createPrismInputMapper, readPrismRecoveryIdentity, readPrismBoardLesson, readPrismBoardTitle,
    // Normalize VM-realm data at the test boundary; production uses one browser realm.
    createPrismSessionRules: (options: PrismSessionOptions) => realPorts ? createPrismSessionRules(structuredClone(options)) : ({
      gameId: "prism-breaker", rulesVersion: "1.0.0", contentVersion: "1.0.0",
      inspect: (state: ReturnType<typeof initial>) => ({ boardId: state.core.stageId, phase: state.core.phase, score: state.core.score, attempt: state.attempt }),
      readBoard: (state: ReturnType<typeof initial>) => ({ stage: { id: state.core.stageId }, state: state.core }),
    }),
    createGameRuntime: (_rules: unknown, options: { seed: number; players: string[]; ports: { render(snapshot: unknown): void; sampleInput(context: { tick: number; players: { playerId: string; sequence: number }[] }): unknown; audio?(previous: unknown, current: unknown): void } }) => {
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
        render() { options.ports.render(this.snapshot()); }, sample() { return options.ports.sampleInput({ tick: 1, players: [{ playerId: "local", sequence: -1 }] }); },
        audio(cue: GeneratedGameCueId | null) { const before = this.snapshot(); this.state.feedback.cue = cue; options.ports.audio?.(before, this.snapshot()); } };
      engines.push(engine); return engine;
    },
    createBrowserGameLoop: (engine: typeof engines[number], options: { onSuspend(reason: string): void }) => {
      let running = false;
      const stop = (reason: string) => { const wasRunning = running; running = false; engine.pause(); if (wasRunning) options.onSuspend(reason); };
      suspend = stop;
      return { start() { starts++; running = true; engine.resume(); }, stop() { stop("stop"); }, dispose() { stop("dispose"); } };
    },
    createPrismPresentation: () => ({ readMeshes: () => [], project: (state: unknown, ratio: number) => { sceneAspects.push(ratio); return state; } }),
    createGameSceneAdapter: (options: { signal: AbortSignal; onUnavailable(): void; width: number; height: number }) => {
      sceneSizes.push({ width: options.width, height: options.height });
      if (options.width * options.height > GAME_SCENE_LIMITS.maxPixels || Math.max(options.width, options.height) > GAME_SCENE_LIMITS.maxDimension) throw new Error("invalid-options");
      const adapter = { destroyed: false, offers: 0, offer() { this.offers++; }, async flush() {}, getSnapshot: () => ({}), resize() {},
        destroy() { this.destroyed = true; }, unavailable: options.onUnavailable };
      options.signal.addEventListener("abort", () => { adapter.destroy(); options.onUnavailable(); }, { once: true });
      adapters.push(adapter);
      return defer ? new Promise(resolve => pending.push(() => resolve(adapter))) : Promise.resolve(adapter);
    },
  });
  return { elements, engines, adapters, pending, controls, events, audio, audioPending, activation, audioObservation, audioContext, recovery, canvas, sceneSizes, sceneAspects, tilt, visibility,
    suspend: (reason: string) => suspend(reason),
    actualRuntime: () => actualRuntime!, starts: () => starts, disconnected: () => disconnected };
}
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

describe("hosted review context", () => {
  it("uses the host's account scope in the actual browser controller and never reads the development slot", async () => {
    const first = harness(false, false, true, { reviewDataset: { arcadeReview: "1", reviewScope: "a".repeat(64) } });
    const second = harness(false, false, true, { reviewDataset: { arcadeReview: "1", reviewScope: "b".repeat(64) } });
    await settle();
    expect(first.recovery.databaseOptions).toEqual([{ databaseName: "plasius-prism-board-review-v2-1", timeoutMs: 2000 }]);
    expect(first.recovery.options[0]!.scope).toBe(`board-review-v2-1-${"a".repeat(64)}`);
    expect(second.recovery.options[0]!.scope).toBe(`board-review-v2-1-${"b".repeat(64)}`);
    first.events.get("pagehide")!(); second.events.get("pagehide")!();
  });
  it("stops controller initialization if a hosted page lacks its validated context", () => {
    expect(() => harness(false, false, true, { reviewDataset: { arcadeReview: "1" } })).toThrow("Review context unavailable");
  });
});

describe("context-sensitive touch and optional tilt", () => {
  const centred = async (page: ReturnType<typeof harness>) => {
    page.elements["tilt-enable"]!.onclick(); page.tilt.grant(); await settle();
    page.tilt.hasReading = true; page.elements["tilt-centre"]!.onclick();
  };

  it("serves with a playfield tap and follows the direct press target through actual runtime ticks", async () => {
    const page = harness(false, false, true); await settle(); page.elements.play!.onclick(); await settle();
    page.controls.pointer = { x: -0.6, y: 0.4 }; page.controls.tap = true;
    page.actualRuntime().advance(1000 / 60);
    expect(page.actualRuntime().snapshot().state.core!.phase).toBe("playing");
    for (let frame = 0; frame < 10; frame++) page.actualRuntime().advance(50);
    const paddle = page.actualRuntime().snapshot().state.core!.paddles[0]!;
    expect(paddle.x).toBe(-6.1); expect(paddle.y).toBe(0);
    expect(page.actualRuntime().snapshot().state.layout).toBe("board");
    expect(page.actualRuntime().checkpoint().rulesVersion).toBe("2.0.0");
    expect(html).not.toContain('aria-label="Alternative directional controls"');
    page.events.get("pagehide")!();
  });

  it("requires deliberate permission and a real reading before centring; touch is always available", async () => {
    const page = harness(); await settle(); expect(page.tilt.enables).toBe(0);
    page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    page.elements["tilt-enable"]!.onclick(); expect(page.tilt.enables).toBe(1);
    expect(page.elements["tilt-enable"]!.disabled).toBe(true);
    page.elements["tilt-enable"]!.onclick(); expect(page.tilt.enables).toBe(1);
    page.tilt.grant(); await settle(); expect(page.tilt.centres).toBe(0);
    page.elements["tilt-centre"]!.onclick(); expect(page.tilt.state).toBe("calibrating");
    expect(page.elements["tilt-status"]!.textContent).toContain("reading");
    page.tilt.hasReading = true; page.elements["tilt-centre"]!.onclick(); expect(page.tilt.state).toBe("ready");
    page.elements.resume!.onclick(); expect(page.tilt.state).toBe("ready");
    expect(page.engines.at(-1)!.status()).toBe("running");
    expect(page.elements["tilt-status"]!.textContent).toContain("Touch");
  });

  it("keeps focus on usable motion controls through permission, centring and switching back to touch", async () => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    page.elements["tilt-enable"]!.onclick(); expect(page.elements["tilt-off"]!.focus).toHaveBeenCalled();
    page.tilt.grant(); await settle(); expect(page.elements["tilt-centre"]!.focus).toHaveBeenCalled();
    page.elements["tilt-off"]!.onclick(); expect(page.elements["tilt-enable"]!.focus).toHaveBeenCalled();
  });

  it("does not steal focus when the player navigates during the permission request", async () => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    page.elements["tilt-enable"]!.onclick(); page.elements.resume!.focus(); page.tilt.grant(); await settle();
    expect(page.elements["tilt-centre"]!.focus).not.toHaveBeenCalled();
  });

  it.each(["denied", "unavailable", "cancelled", "rejected"])("retains playable touch after %s sensor permission", async result => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    page.elements["tilt-enable"]!.onclick();
    if (result === "rejected") page.tilt.pending.shift()!.reject(new Error("private-sensor-detail")); else page.tilt.grant(result);
    await settle(); expect(page.elements["tilt-status"]!.textContent).toMatch(/touch/i);
    expect(page.elements["tilt-status"]!.textContent).not.toContain("private-sensor-detail");
    expect(page.elements["tilt-enable"]!.disabled).toBe(false);
    page.elements.resume!.onclick(); expect(page.engines.at(-1)!.status()).toBe("running");
  });

  it("samples calibrated tilt at actual ticks but gives direct touch priority without saving sensor fields", async () => {
    const page = harness(false, false, true); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    await centred(page); page.tilt.value = { x: 1, y: -0.5, rotation: 1 }; page.elements.resume!.onclick();
    page.actualRuntime().advance(50); const moved = page.actualRuntime().snapshot().state.core!.paddles[0]!;
    expect(moved.x).toBeCloseTo(6.1 * 0.05, 12); expect(moved.y).toBe(0);
    page.controls.pointer = { x: -0.1, y: 0.1 };
    for (let frame = 0; frame < 10; frame++) page.actualRuntime().advance(100);
    const touched = page.actualRuntime().snapshot().state.core!.paddles[0]!;
    expect(touched.x).toBeCloseTo(-0.61 / prismBoardPointerRange(960 / 540, 0.9), 12); expect(touched.y).toBe(0);
    page.elements.pause!.onclick(); page.elements.save!.onclick(); await settle();
    expect(JSON.stringify(page.recovery.stages)).not.toMatch(/"(?:tilt|gesture|alpha|beta|gamma|rotation)"/);
    page.events.get("pagehide")!();
  });

  it.each(["pause", "back", "new", "off", "blur", "hidden", "failure", "pagehide"])("stops sensor control on %s", async action => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    await centred(page); page.elements.resume!.onclick(); expect(page.tilt.state).toBe("ready");
    if (action === "off") page.elements["tilt-off"]!.onclick();
    else if (action === "blur" || action === "hidden") page.suspend(action);
    else if (action === "failure") page.adapters.at(-1)!.unavailable();
    else if (action === "pagehide") page.events.get("pagehide")!();
    else page.elements[action]!.onclick();
    expect(page.tilt.state).toBe(action === "pagehide" ? "disposed" : "disabled");
    if (action !== "pagehide") expect(page.elements["tilt-status"]!.textContent).toMatch(/touch/i);
  });

  it.each(["resume", "back", "off", "new", "pagehide"])("ignores a late permission response after %s", async action => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    page.elements["tilt-enable"]!.onclick(); expect(page.tilt.enables).toBe(1);
    if (action === "pagehide") page.events.get("pagehide")!();
    else page.elements[action === "off" ? "tilt-off" : action]!.onclick();
    const status = page.elements["tilt-status"]!.textContent;
    // The owning runtime cancels permission. Also prove the host ignores an old
    // completion if a callback was already queued before that cancellation.
    page.tilt.pending.shift()!.resolve("granted"); await settle();
    expect(page.elements["tilt-status"]!.textContent).toBe(status);
    expect(page.tilt.state).toBe(action === "pagehide" ? "disposed" : "disabled");
  });

  it("stops calibrated control when restoring a saved game, preserving exact paused state", async () => {
    const page = harness(false, false, true); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    page.elements.save!.onclick(); await settle(); const saved = page.recovery.stages[0]!;
    await centred(page); page.elements.restore!.onclick(); await settle();
    expect(page.tilt.state).toBe("disabled"); expect(page.actualRuntime().checkpoint()).toEqual(saved);
    expect(page.actualRuntime().status()).toBe("paused"); page.events.get("pagehide")!();
  });

  it("pauses fairly when screen rotation or an invalid reading removes calibrated tilt", async () => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); page.elements.pause!.onclick();
    await centred(page); page.elements.resume!.onclick(); page.tilt.state = "calibrating";
    page.engines.at(-1)!.render();
    expect(page.engines.at(-1)!.status()).toBe("paused"); expect(page.elements.menu!.open).toBe(true);
    expect(page.elements["tilt-status"]!.textContent).toContain("centre again");
    page.elements.resume!.onclick(); expect(page.engines.at(-1)!.status()).toBe("running"); expect(page.tilt.state).toBe("disabled");
  });

  it("retains centred tilt through automatic chamber preparation but cancels it on explicit pause", async () => {
    const page = harness(true); page.pending[0]!(); await settle(); page.elements.resume!.onclick(); page.elements.pause!.onclick();
    await centred(page); page.elements.resume!.onclick(); const engine = page.engines[0]!;
    engine.state.core.phase = "complete"; engine.render(); page.elements.continue!.onclick();
    engine.state.attempt++; engine.state.core.stageId = "pt-02"; engine.state.core.phase = "ready"; engine.render();
    expect(page.tilt.state).toBe("ready"); page.pending.at(-1)!(); await settle(); expect(engine.status()).toBe("running");
    engine.state.attempt++; engine.state.core.stageId = "pt-03"; engine.render(); page.elements.pause!.onclick();
    page.pending.at(-1)!(); await settle(); expect(engine.status()).toBe("paused"); expect(page.tilt.state).toBe("disabled");
  });

  it.each([["complete", 2], ["lost", 4]] as const)("carries a %s playfield tap into deliberate next-scene play", async (phase, buttons) => {
    const page = harness(true); page.pending[0]!(); await settle(); page.elements.resume!.onclick();
    const engine = page.engines[0]!; engine.state.core.phase = phase; engine.render(); page.controls.tap = true;
    expect(engine.sample()).toMatchObject([{ buttons }]);
    engine.state.attempt++; engine.state.core.stageId = "pt-02"; engine.state.core.phase = "ready"; engine.render();
    page.pending.at(-1)!(); await settle(); expect(engine.status()).toBe("running");
  });

  it.each(["blur", "hidden"])("cancels an automatic next scene on %s, including calibrated input", async reason => {
    const page = harness(true); page.pending[0]!(); await settle(); page.elements.resume!.onclick(); page.elements.pause!.onclick();
    await centred(page); page.elements.resume!.onclick(); const engine = page.engines[0]!;
    engine.state.core.phase = "complete"; page.controls.tap = true; engine.sample();
    engine.state.attempt++; engine.state.core.stageId = "pt-02"; engine.state.core.phase = "ready"; engine.render();
    if (reason === "hidden") { page.visibility.visibilityState = "hidden"; page.events.get("document:visibilitychange")?.(); }
    else page.events.get("blur")?.();
    page.suspend(reason); page.pending.at(-1)!(); await settle();
    expect(engine.status()).toBe("paused"); expect(page.tilt.state).toBe("disabled");
  });
});

describe("gallery to immersive play", () => {
  it("continues the first endless scene after the player has chosen play", async () => {
    const page = harness(true, false, true); page.pending[0]!(); await settle(); page.elements.endless!.onclick();
    page.actualRuntime().advance(1000 / 60); expect(page.actualRuntime().status()).toBe("paused");
    page.pending.at(-1)!(); await settle(); expect(page.actualRuntime().status()).toBe("running");
    page.events.get("pagehide")!();
  });

  it.each(["blur", "hidden"])("cancels gallery entry's pending scene on %s while the animation loop is stopped", async reason => {
    const page = harness(true); page.elements.play!.onclick();
    if (reason === "hidden") { page.visibility.visibilityState = "hidden"; page.events.get("document:visibilitychange")?.(); }
    else page.events.get("blur")?.();
    page.suspend(reason); for (const resolve of page.pending) resolve(); await settle();
    expect(page.starts()).toBe(0); expect(page.engines.at(-1)!.status()).toBe("paused");
    expect(page.elements.menu!.open).toBe(true);
  });

  it.each([[1366, 1024, 2], [1024, 1366, 2], [390, 844, 3], [2732, 2048, 2]])("fits %ix%i at density %i inside the published GPU budget without distorting its aspect", async (width, height, ratio) => {
    const page = harness(false, false, false, {}, { width, height, ratio }); await settle();
    expect(page.elements.resume!.disabled).toBe(false);
    for (const size of page.sceneSizes) {
      expect(size.width * size.height).toBeLessThanOrEqual(GAME_SCENE_LIMITS.maxPixels);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(GAME_SCENE_LIMITS.maxDimension);
      expect(size.width / size.height).toBeCloseTo(width / height, 2);
    }
    expect(page.sceneAspects[0]).toBeCloseTo(width / height, 4);
  });

  it("keeps a visible escape route when the renderer fails during a game", async () => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); page.adapters.at(-1)!.unavailable();
    expect(page.elements.pause!.disabled).toBe(false); expect(page.elements.menu!.open).toBe(true);
    page.elements.back!.onclick(); expect(page.elements.app!.dataset.view).toBe("gallery");
  });
  it("opens on the gallery with no running simulation or sound", async () => {
    const page = harness(); await settle();
    expect(page.elements.app!.dataset.view).toBe("gallery"); expect(page.elements.stage!.inert).toBe(true);
    expect(page.engines[0]!.status()).toBe("paused"); expect(page.starts()).toBe(0); expect(page.audio.cues).toEqual([]);
  });

  it.each([["play", "campaign"], ["learn", "tutorial"], ["endless", "endless"]])("enters %s directly with one deliberate start action", async (button, mode) => {
    const page = harness(false, false, true); await settle(); page.elements[button]!.onclick(); await settle();
    expect(page.elements.app!.dataset.view).toBe("game"); expect(page.elements.gallery!.hidden).toBe(true);
    expect(page.elements.stage!.inert).toBe(false); expect(page.elements.menu!.open).toBe(false);
    expect(page.elements.mode!.value).toBe(mode); expect(page.actualRuntime().status()).toBe("running");
    expect(page.canvas.focus).toHaveBeenCalled();
  });

  it("pauses for the settings dialog and explicitly resumes with focus restored", async () => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle();
    page.elements.pause!.onclick(); expect(page.elements.menu!.open).toBe(true); expect(page.engines.at(-1)!.status()).toBe("paused");
    expect(page.elements.resume!.focus).toHaveBeenCalled();
    const prevented = vi.fn(); page.elements.menu!.oncancel({ preventDefault: prevented });
    expect(prevented).toHaveBeenCalled(); expect(page.elements.menu!.open).toBe(false);
    expect(page.engines.at(-1)!.status()).toBe("running"); expect(page.canvas.focus).toHaveBeenCalled();
  });

  it("returns to the gallery without writing or deleting the saved checkpoint", async () => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle();
    page.elements.pause!.onclick(); page.elements.back!.onclick();
    expect(page.elements.app!.dataset.view).toBe("gallery"); expect(page.elements.stage!.inert).toBe(true);
    expect(page.elements.menu!.open).toBe(false); expect(page.engines.at(-1)!.status()).toBe("paused");
    expect(page.recovery.stages).toEqual([]); expect(page.recovery.disposals).toBe(0);
  });

  it("cancels pending auto-start when the player pauses or returns to the gallery", async () => {
    const page = harness(true); page.elements.play!.onclick(); page.elements.pause!.onclick();
    for (const resolve of page.pending) resolve(); await settle();
    expect(page.starts()).toBe(0); expect(page.elements.menu!.open).toBe(true);
    page.elements.play!.onclick(); page.elements.back!.onclick();
    for (const resolve of page.pending) resolve(); await settle();
    expect(page.starts()).toBe(0); expect(page.elements.app!.dataset.view).toBe("gallery");
  });

  it("shows only the action relevant to the current board phase", async () => {
    const page = harness(); await settle(); page.elements.play!.onclick(); await settle(); const engine = page.engines.at(-1)!;
    expect(page.elements.launch!.hidden).toBe(false); expect(page.elements.continue!.hidden).toBe(true); expect(page.elements.retry!.hidden).toBe(true);
    engine.state.core.phase = "playing"; engine.render(); expect(page.elements.launch!.hidden).toBe(true);
    engine.state.core.phase = "complete"; engine.render(); expect(page.elements.continue!.hidden).toBe(false);
    engine.state.core.phase = "lost"; engine.render(); expect(page.elements.retry!.hidden).toBe(false); expect(page.elements.continue!.hidden).toBe(true);
  });
});

describe("private local checkpoint recovery", () => {
  it("opens only the development slot, loads once and never writes on startup, play or a new session", async () => {
    const page = harness(); await settle();
    expect(page.recovery.databaseOptions).toEqual([{ databaseName: "plasius-prism-board-development-v2-1", timeoutMs: 2000 }]);
    expect(page.recovery.options[0]).toMatchObject({ scope: "private-prism-board-v2-1", timeoutMs: 2000,
      identity: { gameId: "prism-breaker", rulesVersion: "1.0.0", contentVersion: "1.0.0" } });
    expect(page.recovery.loads).toBe(1); expect(page.elements.save!.disabled).toBe(false); expect(page.elements.restore!.disabled).toBe(true);
    page.elements.resume!.onclick(); page.elements.pause!.onclick(); page.elements.new!.onclick(); await settle();
    expect(page.recovery.stages).toEqual([]); expect(page.recovery.loads).toBe(1);
    await expect(page.recovery.options[0]!.cloud.read({ scope: "private-prism-board-v2-1", gameId: "prism-breaker" }, new AbortController().signal)).rejects.toThrow();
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
    const rules = createPrismSessionRules({ mode: "campaign", profile: "expert", slots: ["local"], layout: "board" });
    const engine = createGameRuntime(rules, { seed: 37, players: ["local"] });
    expect(engine.enqueue({ type: "gameInput", version: "1.0.0", tick: 1, sequence: 1, playerId: "local", axes: { x: 0, y: 0, z: 0 }, buttons: 1 })).toBe("accepted");
    engine.advance(50); engine.pause();
    const checkpoint = engine.checkpoint(); engine.dispose();
    const saved = createSaveSession({ scope: "private-prism-board-v2-1", identity: { gameId: rules.gameId, rulesVersion: rules.rulesVersion, contentVersion: rules.contentVersion }, local,
      cloud: { async read() { throw new Error("offline"); }, async write() { throw new Error("offline"); } } });
    await saved.load(); expect(await saved.stage(checkpoint)).toEqual({ status: "stored" }); saved.dispose();
    const page = harness(false, false, true, { local }); await settle(); const previous = page.actualRuntime();
    expect(page.elements.restore!.disabled).toBe(false); page.elements.restore!.onclick(); await settle();
    expect(previous.status()).toBe("disposed"); expect(page.actualRuntime().checkpoint()).toEqual(checkpoint);
    expect(page.actualRuntime().status()).toBe("paused"); expect(page.elements.mode!.value).toBe("campaign"); expect(page.elements.profile!.value).toBe("expert");
    expect(page.elements.announcement!.textContent).toBe("Board ready. Choose Resume to continue.");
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

  it.each([{ type: "gameRecoveryJournal", version: "9.0.0", scope: "private-prism-board-v2-1", gameId: "prism-breaker" }, { invalid: true }])(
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
    expect(page.elements.announcement!.textContent).toBe("Board ready. Resume, then tap to serve.");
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
    expect(page.events.has("blur")).toBe(false); expect(page.events.has("document:visibilitychange")).toBe(false);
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
