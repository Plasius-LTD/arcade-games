import type { GameSceneMesh, GameSceneSnapshot } from "@plasius/gpu-shared/game-scene";
import { createPrismRules, prismBarrierAt, PRISM_PROFILES, PRISM_BOARD_WORLD as PRISM_WORLD, type PrismProfileId, type PrismStage, type PrismVector } from "./rules.js";
import { centre, halfSize, instance, cuboid, triangle, type Colour } from "./geometry.js";
import { prismBoardCamera, PRISM_BOARD_SCENE_SCALE } from "./board-viewport.js";

const palette: readonly Colour[] = [[0.02, 0.6, 0.68], [0.34, 0.05, 0.78], [0.85, 0.08, 0.1], [1, 0.46, 0.03], [0.03, 0.6, 0.2], [0.06, 0.2, 0.75]];
const masonry: readonly Colour[] = [[0.66, 0.23, 0.12], [0.76, 0.32, 0.17], [0.53, 0.18, 0.10], [0.84, 0.45, 0.25], [0.64, 0.33, 0.20], [0.74, 0.39, 0.22]];
const upright = ([x, y, z]: readonly number[]): PrismVector => [x!, -z!, y!];
const white: Colour = [1, 0.99, 0.88], ink: Colour = [0.035, 0.055, 0.11];
const tint = (colour: Colour, amount: number): Colour => colour.map(c => Math.min(1, c * amount)) as unknown as Colour;

/** Original chamfered game pieces, authored through the existing triangle layout. */
function piece(output: number[], x: number, y: number, z: number, colour: Colour) {
  const cut = Math.min(x, z) * 0.32;
  const ring = [[-x + cut, -z], [x - cut, -z], [x, -z + cut], [x, z - cut],
    [x - cut, z], [-x + cut, z], [-x, z - cut], [-x, -z + cut]];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
    const loA: PrismVector = [a[0]!, -y, a[1]!], loB: PrismVector = [b[0]!, -y, b[1]!];
    const hiA: PrismVector = [a[0]! * 0.94, y, a[1]! * 0.9], hiB: PrismVector = [b[0]! * 0.94, y, b[1]! * 0.9];
    triangle(output, [0, y, 0], hiB, hiA, colour);
    triangle(output, loA, hiA, hiB, tint(colour, 0.68)); triangle(output, loA, hiB, loB, tint(colour, 0.68));
    triangle(output, [0, -y, 0], loA, loB, tint(colour, 0.4));
  }
}
function sphere(output: number[], radius: number, colour: Colour) {
  const slices = 12, rings = 6;
  const point = (ring: number, slice: number): PrismVector => [
    radius * Math.sin(ring * Math.PI / rings) * Math.cos(slice * Math.PI * 2 / slices),
    radius * Math.cos(ring * Math.PI / rings),
    radius * Math.sin(ring * Math.PI / rings) * Math.sin(slice * Math.PI * 2 / slices),
  ];
  for (let slice = 0; slice < slices; slice++) {
    triangle(output, [0, radius, 0], point(1, slice + 1), point(1, slice), colour);
    triangle(output, [0, -radius, 0], point(rings - 1, slice), point(rings - 1, slice + 1), colour);
    for (let ring = 1; ring < rings - 1; ring++) {
      triangle(output, point(ring, slice), point(ring, slice + 1), point(ring + 1, slice + 1), colour);
      triangle(output, point(ring, slice), point(ring + 1, slice + 1), point(ring + 1, slice), colour);
    }
  }
}

/** Upright masonry rendering; bounded fracture effects never change rules or saves. */
export function createPrismBoardPresentation(stage: PrismStage, slots: readonly string[], profileId: PrismProfileId) {
  const rules = createPrismRules(stage, slots, profileId), profile = PRISM_PROFILES[profileId];
  const prepared: GameSceneMesh[] = [];
  const mesh = (id: string, author: (output: number[]) => void) => { const output: number[] = []; author(output); prepared.push({ id, vertices: new Float32Array(output) }); };
  mesh("board", output => {
    // The structure sits against a dark recess, rather than a neon court/grid.
    cuboid(output, [0, -0.82, 0], [80, 0.12, 80], [0.014, 0.027, 0.044]);
    cuboid(output, [0, -0.62, -2.8], [7.45, 0.12, 6.55], [0.065, 0.08, 0.095]);
    for (const x of [-7.18, 7.18]) {
      cuboid(output, [x, -0.15, 0], [0.18, 0.38, 9.1], [0.28, 0.25, 0.20]);
      cuboid(output, [x, 0.24, 0], [0.22, 0.06, 9.1], [0.50, 0.45, 0.36]);
      for (let z = -8; z < 9; z += 1.2) cuboid(output, [x, 0.31, z], [0.22, 0.012, 0.025], [0.20, 0.18, 0.15]);
    }
    cuboid(output, [0, -0.15, 9.15], [7.36, 0.38, 0.16], [0.29, 0.22, 0.17]);
    // A shallow gable and masonry lintel give the silhouette architectural scale.
    triangle(output, [-7.35, 0.15, 8.85], [0, 0.15, 9.5], [7.35, 0.15, 8.85], [0.37, 0.16, 0.10]);
    cuboid(output, [0, 0.24, 8.85], [7.3, 0.08, 0.12], [0.57, 0.43, 0.28]);
    cuboid(output, [0, -0.2, -9.15], [7.5, 0.3, 0.2], [0.42, 0.38, 0.30]);
    for (let x = -6; x <= 6; x += 1.5) cuboid(output, [x, -0.43, -8.6], [0.35, 0.008, 0.035], [0.63, 0.29, 0.19]);
  });
  mesh("ball", output => sphere(output, PRISM_WORLD.ballRadius, white));
  mesh("ball-shadow", output => piece(output, 0.22, 0.006, 0.22, [0.01, 0.018, 0.035]));
  mesh("mortar", output => piece(output, 0.055, 0.035, 0.04, [0.65, 0.58, 0.44]));
  mesh("spark", output => piece(output, 0.06, 0.04, 0.06, [1, 0.8, 0.28]));
  for (let i = 0; i < 4; i++) mesh(`trail-${i}`, output => sphere(output, 0.10 - i * 0.016, tint([0.48, 0.84, 0.94], 1 - i * 0.18)));
  mesh("health-mark", output => cuboid(output, [0, 0, 0], [0.035, 0.012, 0.14], ink));
  slots.forEach((_, i) => mesh(`paddle-${i}`, output => {
    const colour = i ? palette[2]! : palette[0]!;
    piece(output, profile.paddleX, 0.18, PRISM_WORLD.paddleHalfDepth, colour);
    cuboid(output, [0, 0.19, 0], [profile.paddleX * 0.5, 0.012, 0.045], white);
    for (const side of [-1, 1]) cuboid(output, [side * profile.paddleX * 0.78, 0.19, 0], [0.035, 0.012, 0.12], ink);
  }));
  stage.targets.forEach((target, i) => {
    const glazed = target.kind === "window", door = target.kind === "door-open" || target.kind === "door-shut";
    const colour: Colour = glazed ? [0.28, 0.8, 0.92] : door ? [0.38, 0.16, 0.06] : masonry[i % masonry.length]!;
    for (const damaged of [false, true]) mesh(`${damaged ? "damaged" : "target"}-${i}`, output => {
      const half = halfSize(target.bounds);
      half[1] = 0.10; // Shallow visible relief; collision slab still encloses the ball plane.
      // Recessed mortar and uneven face courses make each target a masonry block.
      piece(output, half[0], half[1], half[2], tint([0.38, 0.34, 0.28], 0.90 + (i % 5) * 0.025));
      cuboid(output, [0, half[1] * 0.25, 0], [half[0] * 0.985, half[1] * 0.82, half[2] * 0.975], colour);
      for (let mark = 0; mark < 3; mark++) cuboid(output,
        [(mark - 1) * half[0] * 0.5, half[1] * 1.075, ((i + mark) % 3 - 1) * half[2] * 0.3],
        [0.06, 0.008, 0.018], tint(colour, 0.72));
      if (damaged) for (let part = 0; part < 4; part++) cuboid(output,
        [(part % 2 ? 0.08 : -0.04), half[1] * 1.09, (part - 1.5) * half[2] * 0.4],
        [0.035, 0.012, half[2] * 0.24], ink);
      if (glazed) {
        cuboid(output, [0, 0.12, 0], [0.035, 0.016, half[2] * 0.95], ink);
        cuboid(output, [0, 0.12, 0], [half[0] * 0.97, 0.016, 0.035], ink);
      }
      if (door) {
        for (const x of [-0.48, -0.16, 0.16, 0.48]) cuboid(output, [x, 0.12, 0], [0.012, 0.012, half[2] * 0.92], tint(colour, 0.55));
        cuboid(output, [0.48, 0.15, -0.10], [0.08, 0.03, 0.055], [0.82, 0.54, 0.16]);
      }
      if (target.opens.length) {
        const y = half[1] + 0.025;
        triangle(output, [0, y, -0.20], [-0.2, y, 0], [0, y, 0.2], white);
        triangle(output, [0, y, -0.20], [0, y, 0.2], [0.2, y, 0], white);
      }
    });
    mesh(`fragment-${i}`, output => piece(output, 0.22, glazed ? 0.025 : 0.16, 0.14, colour));
    if (target.kind === "door-open") {
      mesh(`rear-chamber-${i}`, output => {
        const front = target.bounds.min[2], back = PRISM_WORLD.maximum[2] - 0.28;
        const middle = (front + back) / 2 - centre(target.bounds)[2];
        cuboid(output, [0, -0.56, middle], [0.95, 0.02, (back - front) / 2], [0.055, 0.13, 0.16]);
      });
      mesh(`open-leaf-${i}`, output => {
        const half = halfSize(target.bounds);
        cuboid(output, [half[0], 0, 0], [half[0], 0.065, half[2]], colour);
        for (const fraction of [0.25, 0.75, 1.25, 1.75]) cuboid(output,
          [half[0] * fraction, 0.07, 0], [0.012, 0.012, half[2] * 0.92], tint(colour, 0.55));
        cuboid(output, [half[0] * 1.56, 0.095, -0.1], [0.08, 0.03, 0.055], [0.82, 0.54, 0.16]);
      });
    }
  });
  stage.barriers.forEach((barrier, i) => mesh(`barrier-${i}`, output => {
    const half = halfSize(barrier.bounds); piece(output, half[0], half[1], half[2], [0.24, 0.3, 0.4]);
    for (let x = -half[0] + 0.12; x < half[0] - 0.05; x += 0.3) cuboid(output, [x, half[1] + 0.018, 0], [0.055, 0.012, half[2] * 0.78], [1, 0.72, 0.25]);
  }));
  stage.fields.forEach((field, i) => mesh(`field-${i}`, output => {
    const half = halfSize(field.bounds), direction = Math.sign(field.force[0]);
    for (const z of [-half[2] * 0.6, 0, half[2] * 0.6]) for (const x of [-3, 0, 3]) {
      const y = -0.42, tip = x + direction * 0.45, tail = x - direction * 0.35;
      if (direction > 0) triangle(output, [tip, y, z], [tail, y, z - 0.22], [tail, y, z + 0.22], [0.11, 0.38, 0.4]);
      else triangle(output, [tip, y, z], [tail, y, z + 0.22], [tail, y, z - 0.22], [0.11, 0.38, 0.4]);
    }
  }));
  let previous: { tick: number; health: number[] } | undefined;
  let rubble: { tick: number; index: number; at: PrismVector }[] = [];
  let impacts: { tick: number; index: number; at: PrismVector }[] = [];
  function project(raw: unknown, aspectRatio = 16 / 9, options: { reducedMotion?: boolean } = {}): GameSceneSnapshot {
    const camera = prismBoardCamera(aspectRatio);
    const state = rules.parseState(raw);
    if (!previous || state.tick < previous.tick || options.reducedMotion) { impacts = []; rubble = []; }
    else if (state.tick > previous.tick) {
      state.health.forEach((h, i) => { if (h.remaining < previous!.health[i]!) impacts.push({ tick: state.tick, index: i, at: centre(stage.targets[i]!.bounds) }); });
      state.health.forEach((h, i) => {
        if (!h.remaining && previous!.health[i] && stage.targets[i]!.kind !== "door-open") rubble.push({ tick: state.tick, index: i, at: centre(stage.targets[i]!.bounds) });
      });
      rubble = rubble.filter(hit => state.tick - hit.tick < 120).slice(-16);
      impacts = impacts.filter(hit => state.tick - hit.tick < 24).slice(-8);
    }
    previous = { tick: state.tick, health: state.health.map(h => h.remaining) };
    const at = state.ball.position, instances = [
      instance("board", "board", [0, 0, 0]),
      instance("ball-shadow", "ball-shadow", [at[0] + 0.1, -0.42, at[2] + 0.1]),
      instance("ball", "ball", at),
    ];
    if (state.phase === "playing") for (let i = 0; i < 4; i++) {
      const behind = at.map((v, axis) => v - state.ball.velocity[axis]! * (i + 1) * 0.035) as PrismVector;
      instances.push(instance(`ball-trail-${i}`, `trail-${i}`, behind));
    }
    state.paddles.forEach((p, i) => instances.push(instance(`paddle-${i}`, `paddle-${i}`, [p.x, 0, PRISM_WORLD.paddleZ])));
    const opened = new Set<string>();
    stage.targets.forEach((target, i) => {
      const remaining = state.health[i]!.remaining;
      if (!remaining) {
        target.opens.forEach(id => opened.add(id));
        if (target.kind === "door-open") {
          const position = centre(target.bounds);
          const strike = impacts.find(hit => hit.index === i);
          const progress = strike ? Math.min(1, (state.tick - strike.tick + 2) / 14) : 1;
          const angle = (1 - (1 - progress) ** 2) * Math.PI / 2;
          const c = Math.cos(angle), s = Math.sin(angle);
          const leaf = instance(`open-leaf-${i}`, `open-leaf-${i}`, [target.bounds.min[0], 0.04, position[2]]);
          instances.push(instance(`rear-chamber-${i}`, `rear-chamber-${i}`, position),
            { ...leaf, basis: { right: [c, 0, s], up: [0, 1, 0], forward: [-s, 0, c] } });
        }
        return;
      }
      const position = centre(target.bounds);
      const strike = impacts.find(hit => hit.index === i);
      if (strike) position[1] -= 0.10 * Math.sin(Math.PI * Math.min(1, (state.tick - strike.tick) / 12));
      instances.push(instance(`target-${i}`, `${remaining < target.health ? "damaged" : "target"}-${i}`, position));
      for (let bar = 0; bar < (target.kind === "window" ? 0 : remaining); bar++) instances.push(instance(`health-${i}-${bar}`, "health-mark",
        [position[0] + (target.opens.length ? 0.42 : 0) + (bar - (remaining - 1) / 2) * 0.18,
          0.125, position[2]]));
    });
    stage.barriers.forEach((barrier, i) => { if (!opened.has(barrier.id)) instances.push(instance(`barrier-${i}`, `barrier-${i}`, centre(prismBarrierAt(barrier, state.tick)))); });
    stage.fields.forEach((field, i) => instances.push(instance(`field-${i}`, `field-${i}`, [centre(field.bounds)[0], 0, centre(field.bounds)[2]])));
    impacts.forEach((hit, index) => {
      if (stage.targets[hit.index]!.kind === "door-open") return;
      const age = (state.tick - hit.tick) / 24;
      for (let ray = 0; ray < 6; ray++) {
        const angle = ray * Math.PI / 3, distance = 0.3 + age * 0.9;
        instances.push(instance(`mortar-${index}-${ray}`, "mortar", [hit.at[0] + Math.cos(angle) * distance * 0.6, 0.16 + age * 0.25, hit.at[2] + Math.sin(angle) * distance * 0.35 - age * age * 1.2]));
        instances.push(instance(`impact-${index}-${ray}`, "spark", [hit.at[0] + Math.cos(angle) * distance, 0.5 + (1 - age) * 0.15, hit.at[2] + Math.sin(angle) * distance]));
      }
    });
    rubble.forEach(hit => {
      const seconds = (state.tick - hit.tick) * PRISM_WORLD.tickSeconds;
      for (let piece = 0; piece < 4; piece++) {
        const direction = piece % 2 ? 1 : -1;
        const fragment = instance(`rubble-${hit.index}-${piece}`, `fragment-${hit.index}`, [
          hit.at[0] + direction * (0.2 + seconds * (0.6 + piece * 0.12)),
          hit.at[1] + seconds * (0.8 + piece * 0.15),
          hit.at[2] + seconds * (1.2 + piece * 0.2) - 4.9 * seconds * seconds,
        ]);
        instances.push(fragment);
      }
    });
    return { type: "gameScene", version: "1.0.0", tick: state.tick, time: state.tick * PRISM_WORLD.tickSeconds,
      camera: { ...camera, eye: upright(camera.eye), target: upright(camera.target) },
      instances: instances.map(item => ({ ...item, position: upright(item.position).map(n => n * PRISM_BOARD_SCENE_SCALE) as PrismVector,
        basis: item.id.startsWith("rubble-") ? (() => {
          const hit = rubble.find(h => item.id.startsWith(`rubble-${h.index}-`))!;
          const angle = (state.tick - hit.tick) * 0.07 * (Number(item.id.split("-").at(-1)) % 2 ? 1 : -1);
          return { right: [Math.cos(angle), Math.sin(angle), 0] as PrismVector,
            up: [-Math.sin(angle), Math.cos(angle), 0] as PrismVector, forward: [0, 0, 1] as PrismVector };
        })() : item.basis,
        scale: PRISM_BOARD_SCENE_SCALE })) };
  }
  return { readMeshes: () => prepared.map(({ id, vertices }) => {
    const transformed = vertices.slice();
    for (let offset = 0; offset < transformed.length; offset += 12) {
      transformed.set(upright([...vertices.subarray(offset, offset + 3)]), offset);
      transformed.set(upright([...vertices.subarray(offset + 3, offset + 6)]), offset + 3);
    }
    return { id, vertices: transformed };
  }), project };
}

