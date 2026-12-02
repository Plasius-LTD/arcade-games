import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

// Execute the development fixture's actual controller against in-memory ports.
// No real browser or GPU is driven here; native interaction is checked separately.
const html = readFileSync(new URL("./fixtures/prism-play.html", import.meta.url), "utf8");
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)![1]!.replace(/^import .*;$/gm, "");
const initial = (profile = "standard") => ({ profile, mode: "tutorial", attempt: 1, index: 0,
  core: { stageId: "pt-01", phase: "ready", score: 0, lives: 4, paddles: [{ slot: "local", x: 0, y: 0 }] } });

function harness(defer = false) {
  const ids = ["mode", "profile", "new", "resume", "pause", "announcement", "board", "score", "lives", "phase", "lesson", "diagnostics", "launch", "continue", "retry"];
  const elements = Object.fromEntries(ids.map(id => [id, { value: id === "mode" ? "tutorial" : "standard", textContent: "", disabled: false, onclick: () => {} }]));
  const canvas = { clientWidth: 960, focus() {} };
  const events = new Map<string, () => void>(), pending: (() => void)[] = [];
  const controls = { sample: () => ({ pointer: null, direction: { x: 0, y: 0 }, buttons: 0 }), clear() {}, pulse() {}, nudge() {}, disposed: false, dispose() { this.disposed = true; } };
  const engines: { state: ReturnType<typeof initial>; status(): string; pause(): void; resume(): void; dispose(): void; render(): void; snapshot(): unknown }[] = [];
  const adapters: { destroyed: boolean; offers: number; offer(): void; flush(): Promise<void>; getSnapshot(): unknown; destroy(): void; unavailable(): void; resize(): void }[] = [];
  let starts = 0, disconnected = false;
  runInNewContext(script, {
    document: { getElementById: (id: string) => elements[id], querySelector: () => canvas, querySelectorAll: () => [] },
    window: { devicePixelRatio: 1, addEventListener: (name: string, callback: () => void) => events.set(name, callback) },
    AbortController,
    ResizeObserver: class { observe() {} disconnect() { disconnected = true; } },
    createBrowserGameControls: () => controls,
    createPrismInputMapper: () => () => ({}),
    createPrismSessionRules: () => ({
      inspect: (state: ReturnType<typeof initial>) => ({ boardId: state.core.stageId, phase: state.core.phase, score: state.core.score, attempt: state.attempt }),
      readBoard: (state: ReturnType<typeof initial>) => ({ stage: { id: state.core.stageId }, state: state.core }),
    }),
    createGameRuntime: (_rules: unknown, options: { ports: { render(snapshot: unknown): void } }) => {
      let status = "running";
      const engine = { state: initial(), status: () => status, pause() { status = "paused"; }, resume() { status = "running"; },
        dispose() { status = "disposed"; }, snapshot() { return { tick: 0, state: structuredClone(this.state) }; },
        render() { options.ports.render(this.snapshot()); } };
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
  return { elements, engines, adapters, pending, controls, events, starts: () => starts, disconnected: () => disconnected };
}
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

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
