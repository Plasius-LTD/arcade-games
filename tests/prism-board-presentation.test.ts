import { expect, it } from "vitest";
import { parseGameSceneSnapshot } from "@plasius/gpu-shared/game-scene";
import { readPrismBoardChallenge, readPrismBoardEndless } from "../src/games/prism/board.js";
import { createPrismRules } from "../src/games/prism/rules.js";
import { createPrismPresentation } from "../src/games/prism/presentation.js";
import { PRISM_BOARD_SCENE_SCALE as SCALE } from "../src/games/prism/board-viewport.js";

function project(point: number[], eye: readonly number[], target: readonly number[], fov: number, aspect: number) {
  const vector = target.map((n, i) => n - eye[i]!); const length = Math.hypot(...vector);
  const forward = vector.map(n => n / length), right = [1, 0, 0], up = [0, -forward[2]!, forward[1]!];
  const relative = point.map((n, i) => n - eye[i]!);
  const dot = (v: number[]) => v.reduce((s, n, i) => s + n * relative[i]!, 0);
  const depth = dot(forward), height = depth * Math.tan(fov * Math.PI / 360);
  return { x: dot(right) / height / aspect, y: dot(up) / height, depth };
}

it("keeps the upright facade and paddle fully framed in portrait, phone and landscape views", () => {
  const stage = readPrismBoardChallenge("pbc-01");
  const rules = createPrismRules(stage, ["p1"], "standard"), view = createPrismPresentation(stage, ["p1"], "standard");
  for (const aspect of [0.4, 390 / 844, 1024 / 1318, 1366 / 976, 3]) {
    const scene = view.project(rules.initialState(), aspect); expect(parseGameSceneSnapshot(scene)).toEqual(scene);
    expect(scene.camera.eye[2]).toBeGreaterThan(5);
    for (const x of [-7.3, 7.3]) for (const z of [-9.3, 9.3]) {
      const p = project([x * SCALE, -z * SCALE, 0], scene.camera.eye, scene.camera.target, scene.camera.fov, aspect);
      expect(p.depth).toBeGreaterThan(0); expect(Math.abs(p.x)).toBeLessThan(0.95); expect(Math.abs(p.y)).toBeLessThan(0.95);
    }
    const paddle = scene.instances.find(i => i.id === "paddle-0")!;
    const brick = scene.instances.find(i => i.id.startsWith("target-"))!;
    expect(project([...paddle.position], scene.camera.eye, scene.camera.target, scene.camera.fov, aspect).y)
      .toBeLessThan(project([...brick.position], scene.camera.eye, scene.camera.target, scene.camera.fov, aspect).y);
  }
});

it("uses solid colourful pieces, a visible ball and direction cue rather than a surrounding wire chamber", () => {
  const stage = readPrismBoardChallenge("pbc-30"), rules = createPrismRules(stage, ["p1", "p2"], "standard");
  const view = createPrismPresentation(stage, ["p1", "p2"], "standard");
  const meshes = view.readMeshes(), state = rules.step(rules.initialState(), [{ slot: "p1", x: 0, y: 0, launch: true }]);
  const scene = view.project(state);
  expect(meshes.some(m => m.id === "board")).toBe(true); expect(meshes.some(m => m.id === "arena")).toBe(false);
  expect(scene.instances.some(i => i.id === "ball-shadow")).toBe(true);
  expect(scene.instances.some(i => i.id.startsWith("ball-trail"))).toBe(true);
  const colours = new Set(meshes.filter(m => m.id.startsWith("target-")).map(m => [...m.vertices.subarray(6, 9)].join(",")));
  expect(colours.size).toBeGreaterThan(2);
  for (const mesh of meshes) {
    expect([...mesh.vertices].every(Number.isFinite)).toBe(true);
    expect(mesh.vertices.length % 36).toBe(0);
  }
  meshes[0]!.vertices.fill(NaN); expect([...view.readMeshes()[0]!.vertices].every(Number.isFinite)).toBe(true);
});

it("keeps all barrier, current, armour and relay cues in the actual board scene", () => {
  for (let round = 0; round < 24; round++) {
    const { stage } = readPrismBoardEndless({ type: "prismEndlessRecipe", version: "1.0.0", round, choice: round % 8 });
    const rules = createPrismRules(stage, ["p1"], "expert"), view = createPrismPresentation(stage, ["p1"], "expert");
    const state = rules.initialState(), scene = view.project(state);
    expect(parseGameSceneSnapshot(scene)).toEqual(scene);
    expect(scene.instances.filter(i => i.id.startsWith("target-")).length).toBe(stage.targets.length);
    expect(scene.instances.filter(i => i.id.startsWith("health-")).length).toBe(stage.targets.reduce((sum, t) => sum + t.health, 0));
    expect(scene.instances.filter(i => i.id.startsWith("field-")).length).toBe(stage.fields.length);
    expect(scene.instances.filter(i => i.id.startsWith("barrier-")).length).toBe(stage.barriers.length);
    for (const aspect of [NaN, 0.39, 3.01]) expect(() => view.project(state, aspect)).toThrow("invalid-prism-viewport");
    expect(() => view.project({})).toThrow();
  }
});

it("bounds impact feedback, removes cleared gates and resets cosmetics on replay or reduced motion", () => {
  const stage = readPrismBoardChallenge("pbc-30"), rules = createPrismRules(stage, ["p1"], "standard");
  const view = createPrismPresentation(stage, ["p1"], "standard"), initial = rules.initialState();
  view.project(initial);
  // A valid terminal fixture tests presentation history, not completion reachability.
  const cleared = structuredClone(initial);
  cleared.tick = 100; cleared.phase = "stage-complete";
  cleared.health.forEach(h => { h.remaining = 0; });
  cleared.hits = stage.targets.reduce((sum, t) => sum + t.health, 0);
  cleared.score = stage.targets.reduce((sum, t) => sum + 100 + 25 * (t.health - 1), 0);
  const hit = view.project(cleared), sparks = (scene: typeof hit) => scene.instances.filter(i => i.id.startsWith("impact-"));
  expect(sparks(hit)).toHaveLength(48);
  expect(hit.instances.some(i => /^(target|health|barrier)-/.test(i.id))).toBe(false);
  expect(hit.instances.filter(i => i.id.startsWith("rubble-"))).toHaveLength(64);
  expect(view.project(cleared)).toEqual(hit);
  expect(sparks(view.project({ ...cleared, tick: 124 }))).toHaveLength(0);
  view.project(initial); expect(sparks(view.project(cleared))).toHaveLength(48);
  expect(sparks(view.project(initial))).toHaveLength(0);
  expect(sparks(view.project(cleared, 1, { reducedMotion: true }))).toHaveLength(0);
  expect(sparks(createPrismPresentation(stage, ["p1"], "standard").project(cleared))).toHaveLength(0);
});

it("shows a masonry fracture on damage, then falling rotating brick fragments on destruction", () => {
  const stage = readPrismBoardChallenge("pbc-09"), rules = createPrismRules(stage, ["p1"], "standard");
  const view = createPrismPresentation(stage, ["p1"], "standard"), initial = rules.initialState();
  view.project(initial);
  const index = stage.targets.findIndex(t => t.health === 2);
  const damaged = structuredClone(initial);
  damaged.tick = 1; damaged.health[index]!.remaining = 1; damaged.hits = 1; damaged.score = 25;
  const damage = view.project(damaged);
  expect(damage.instances.find(i => i.id === `target-${index}`)?.meshId).toBe(`damaged-${index}`);
  const destroyed = structuredClone(damaged);
  destroyed.tick = 2; destroyed.health[index]!.remaining = 0; destroyed.hits = 2; destroyed.score = 125;
  const hit = view.project(destroyed);
  const chunks = (scene: typeof hit) => scene.instances.filter(i => i.id.startsWith("rubble-"));
  expect(chunks(hit)).toHaveLength(4);
  expect(hit.instances.some(i => i.id === `target-${index}`)).toBe(false);
  expect(view.project(destroyed)).toEqual(hit);
  const fallen = view.project({ ...destroyed, tick: 32 });
  expect(chunks(fallen)[0]!.position[1]).toBeLessThan(chunks(hit)[0]!.position[1]);
  expect(chunks(fallen)[0]!.basis).not.toEqual(chunks(hit)[0]!.basis);
  expect(parseGameSceneSnapshot(fallen)).toEqual(fallen);
  expect(chunks(view.project({ ...destroyed, tick: 122 }))).toHaveLength(0);
  expect(chunks(view.project(initial))).toHaveLength(0);
  expect(chunks(view.project(destroyed, 1, { reducedMotion: true }))).toHaveLength(0);
  expect(chunks(createPrismPresentation(stage, ["p1"], "standard").project(destroyed))).toHaveLength(0);
});

it("renders shallow wall faces instead of deep isolated blocks", () => {
  const view = createPrismPresentation(readPrismBoardChallenge("pbc-01"), ["p1"], "standard");
  const brick = view.readMeshes().find(m => m.id === "target-0")!;
  const depths = Array.from({ length: brick.vertices.length / 12 }, (_, i) => brick.vertices[i * 12 + 2]!);
  expect(Math.max(...depths) - Math.min(...depths)).toBeLessThan(0.24);
});

it("gives a struck surviving brick bounded recoil and mortar dust without shifting the ball or camera", () => {
  const stage = readPrismBoardChallenge("pbc-09"), rules = createPrismRules(stage, ["p1"], "standard");
  const view = createPrismPresentation(stage, ["p1"], "standard"), initial = rules.initialState();
  const before = view.project(initial), index = stage.targets.findIndex(t => t.health === 2);
  const hit = structuredClone(initial); hit.tick = 1; hit.health[index]!.remaining = 1; hit.hits = 1; hit.score = 25;
  const impact = view.project(hit), response = view.project({ ...hit, tick: 5 });
  expect(impact.instances.filter(i => i.id.startsWith("mortar-"))).toHaveLength(6);
  expect(response.instances.find(i => i.id === `target-${index}`)!.position[2])
    .toBeLessThan(before.instances.find(i => i.id === `target-${index}`)!.position[2]);
  expect(response.camera).toEqual(before.camera);
  expect(response.instances.find(i => i.id === "ball")).toEqual(before.instances.find(i => i.id === "ball"));
  expect(view.project({ ...hit, tick: 30 }).instances.some(i => i.id.startsWith("mortar-"))).toBe(false);
  const still = view.project(hit, 16 / 9, { reducedMotion: true });
  expect(still.instances.some(i => i.id.startsWith("mortar-"))).toBe(false);
  expect(still.instances.find(i => i.id === `target-${index}`)!.position).toEqual(before.instances.find(i => i.id === `target-${index}`)!.position);
});

it("keeps an open door intact and shows a recessed chamber after the hit", () => {
  const stage = readPrismBoardChallenge("pbc-02");
  const rules = createPrismRules(stage, ["p1"], "standard");
  const view = createPrismPresentation(stage, ["p1"], "standard");
  const door = stage.targets.findIndex(t => t.kind === "door-open");
  const glass = stage.targets.findIndex(t => t.kind === "window");
  const state = rules.initialState();
  const before = view.project(state);
  expect(before.instances.some(i => i.id === `open-leaf-${door}`)).toBe(false);
  state.tick = 2; state.hits = 2; state.score = 200;
  state.health[door]!.remaining = 0; state.health[glass]!.remaining = 0;
  const after = view.project(state);
  expect(after.instances.some(i => i.id === `target-${door}`)).toBe(false);
  expect(after.instances.some(i => i.id === `open-leaf-${door}`)).toBe(true);
  expect(after.instances.some(i => i.id === `rear-chamber-${door}`)).toBe(true);
  expect(after.instances.some(i => i.id.startsWith(`rubble-${door}-`))).toBe(false);
  expect(after.instances.filter(i => i.id.startsWith(`rubble-${glass}-`))).toHaveLength(4);
  const leaf = (scene: typeof after) => scene.instances.find(i => i.id === `open-leaf-${door}`)!;
  const open = view.project({ ...state, tick: 16 });
  expect(leaf(after).basis.right[2]).toBeLessThan(leaf(open).basis.right[2]);
  expect(after.instances.filter(i => i.id.startsWith("mortar-"))).toHaveLength(6); // Only the glass hit.
  expect(parseGameSceneSnapshot(open)).toEqual(open);
  const restored = createPrismPresentation(stage, ["p1"], "standard").project(state, 1, { reducedMotion: true });
  expect(leaf(restored)).toEqual(leaf(open));
  expect(restored.instances.some(i => i.id.startsWith("rubble-"))).toBe(false);
  const meshes = view.readMeshes();
  for (const item of after.instances) expect(meshes.some(mesh => mesh.id === item.meshId)).toBe(true);
});
