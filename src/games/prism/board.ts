import { readPrismEndlessIdentity, type PrismEndlessRoom } from "./endless.js";
import { parsePrismStage, type PrismBox, type PrismStage } from "./rules.js";

type Mechanic = "plain" | "left-bank" | "right-bank" | "split" | "relay" | "gate" | "double-gate" | "current" | "counter-current";
type Formation = readonly [title: string, rows: readonly string[], mechanic?: Mechanic];
const formations: readonly Formation[] = [
  ["First light", ["xxxxxxx", "xxxxxxx", "xxxxxxx", "xxxxxxx"]],
  ["Glass courtyard", ["xx.d.xx", "xw...wx", "xx...xx", "xx.a.xx"]],
  ["Diamond cut", ["...x...", "..xxx..", ".xxxxx.", "xxxxxxx", ".xxxxx.", "..xxx.."]],
  ["Twin towers", ["xxx.xxx", "xxx.xxx", "xxx.xxx", ".xx.xx.", ".xx.xx."]],
  ["Step up", ["xxxxxxx", ".xxxxxx", "..xxxxx", "...xxxx", "....xxx", ".....xx"]],
  ["Centre split", ["xxx.xxx", "xxx.xxx", "xx...xx", "xx...xx", "xxx.xxx"]],
  ["Locked gatehouse", [".xxDxx.", "xx...xx", "xw...wx", ".xx.xx.", ".xxxxx."]],
  ["Crescent", ["..xxxxx", ".xx..xx", "xx...xx", "xx..xxx", ".xxxxx."]],
  ["Armour line", ["xxxxxxx", "xxxxxxx", "2222222", ".xxxxx."]],
  ["Checker plate", ["x2x2x2x", "2x2x2x2", "x.x.x.x", ".x.x.x.", "xxxxxxx"]],
  ["Crossfire", ["x..x..x", ".x.x.x.", "..xxx..", "xxxxxxx", "..xxx..", ".x.x.x."]],
  ["Pyramid", ["xxxxxxx", ".xxxxx.", ".2x2x2.", "..xxx..", "..2x2..", "...x..."]],
  ["Left bank", ["xxxxx..", "x2x2x..", "xxxxxxx", "..xxxxx"], "left-bank"],
  ["Right bank", ["..xxxxx", "..x2x2x", "xxxxxxx", "xxxxx.."], "right-bank"],
  ["Split channel", ["xx...xx", "xxx.xxx", "2xx.xx2", ".xx.xx.", "xxxxxxx"], "split"],
  ["Relay line", ["rxxxxxx", "xxxxxxx", ".22222.", "..xxx.."], "relay"],
  ["Locked arch", ["r.....r", "xx...xx", "2x...x2", ".xxxxx.", "..222.."], "relay"],
  ["Two keys", ["rxx.xxx", "xxx.xxr", "2xx.xx2", "xxxxxxx", ".x...x."], "relay"],
  ["Swing gate", [".xxxxx.", "xx.x.xx", "x2.x.2x", ".xxxxx.", "..xxx.."], "gate"],
  ["Double swing", ["xx...xx", "2xx.xx2", ".xxxxx.", "..xxx..", ".x.x.x.", "xxxxxxx"], "double-gate"],
  ["Tidal shift", ["xxxx...", ".xxxx..", "..xxxx.", "...xxxx", "..xxxx.", ".xxxx.."], "current"],
  ["Counter current", ["...xxxx", "..xxxx.", ".xxxx..", "xxxx...", ".xxxx..", "..xxxx."], "counter-current"],
  ["Ring break", [".xxxxx.", "xx...xx", "2x...x2", "xx...xx", ".xxxxx.", "..xxx.."], "split"],
  ["Armoured crown", ["xx.x.xx", "2222222", ".xxxxx.", "..2x2..", ".x.x.x.", "x.....x"], "left-bank"],
  ["Zigzag", ["xxxxxx.", "....xx.", ".xxxxx.", ".xx....", ".xxxxxx", "..222.."], "right-bank"],
  ["Relay islands", ["rx...xr", "xx.x.xx", "..xxx..", "xx.x.xx", "2x...x2", "xxxxxxx"], "relay"],
  ["Gatehouse", ["xx...xx", "22...22", "xxxxxxx", ".x2x2x.", "..xxx..", ".xxxxx."], "gate"],
  ["Broken orbit", ["..xxx..", ".xx.xx.", "2x...x2", ".x...x.", "..xxx..", "xx...xx"], "counter-current"],
  ["Prism weave", ["x.x.x.x", ".22222.", "xx.x.xx", ".xxxxx.", "x2.x.2x", "..xxx.."], "double-gate"],
  ["Final mosaic", ["r.x.x.r", "x2x2x2x", ".xxxxx.", "2xx.xx2", ".2x2x2.", "xxxxxxx", "..xxx.."], "relay"],
];
const box = (x: number, z: number, width: number, depth: number): PrismBox =>
  ({ min: [x - width / 2, -0.45, z - depth / 2], max: [x + width / 2, 0.45, z + depth / 2] });
const campaignId = (index: number) => `pbc-${String(index + 1).padStart(2, "0")}`;
const lessonId = (index: number) => `pbt-${String(index + 1).padStart(2, "0")}`;

function author(id: string, rows: readonly string[], mechanic: Mechanic = "plain"): PrismStage {
  const stage: PrismStage = { type: "prismStage", version: "1.0.0", id, layout: "board", targets: [], barriers: [], fields: [] };
  rows.forEach((row, r) => [...row].forEach((cell, c) => {
    if (cell === ".") return;
    const kind = cell === "w" ? "window" : cell === "d" ? "door-open" : cell === "D" ? "door-shut" : undefined;
    const door = kind === "door-open" || kind === "door-shut";
    const x = (c - 3) * 1.75 + (cell !== "a" && r % 2 ? 0.4375 : -0.4375);
    const z = 7.82 - (rows.length - 1 - r) * 1.05;
    stage.targets.push({ id: `brick-${r}-${c}`, bounds: box(x, z + (door ? 0.525 : 0), 1.72, door ? 2.07 : 1.02),
      health: cell === "2" || kind === "door-shut" ? 2 : 1, opens: cell === "r" ? ["relay-gate"] : [],
      ...(kind ? { kind } : {}) });
  }));
  const barrier = (id: string, x: number, z: number, width: number, depth = 0.45) =>
    stage.barriers.push({ id, bounds: box(x, z, width, depth), motion: null });
  if (mechanic === "left-bank" || mechanic === "right-bank") barrier("bank", mechanic === "left-bank" ? -2.5 : 2.5, -0.5, 0.6, 3);
  if (mechanic === "split") { barrier("left-bank", -2.6, -0.5, 0.6, 2); barrier("right-bank", 2.6, -0.5, 0.6, 2); }
  if (mechanic === "relay") {
    barrier("relay-gate", 0, -0.5, 3.8);
    if (!stage.targets.some(t => t.opens.length)) stage.targets[0]!.opens = ["relay-gate"];
  }
  if (mechanic === "gate" || mechanic === "double-gate") {
    barrier("swing-gate", -3.6, -1, 1.4);
    stage.barriers.at(-1)!.motion = { axis: 0, travel: mechanic === "gate" ? 7.2 : 2.4, periodTicks: 600, phaseTicks: 0 };
    if (mechanic === "double-gate") {
      barrier("second-gate", 1.2, -1, 1.4);
      stage.barriers.at(-1)!.motion = { axis: 0, travel: 2.4, periodTicks: 600, phaseTicks: 300 };
    }
  }
  if (mechanic === "current" || mechanic === "counter-current") stage.fields.push({
    id: "current", bounds: { min: [-5.5, -1, -3.5], max: [5.5, 1, 0.5] }, force: [mechanic === "current" ? 0.7 : -0.7, 0, 0],
  });
  return parsePrismStage(stage);
}

/** Thirty game-owned board formations, separate from the rejected chamber content. */
export function listPrismBoardChallenges(): string[] { return formations.map((_, index) => campaignId(index)); }
/** Detached strict stage; no simulation, storage or entropy is owned here. */
export function readPrismBoardChallenge(id: string): PrismStage {
  const index = listPrismBoardChallenges().indexOf(id), entry = formations[index];
  if (!entry) throw new TypeError("unknown-prism-board");
  return author(id, entry[1], entry[2]);
}

const lessons: readonly Formation[] = [
  ["First return", ["..xxx.."]],
  ["Find the angle", ["xx...xx", "..xxx.."]],
  ["Build a bank", ["xx...xx", "xxx.xxx", "..xxx.."], "left-bank"],
  ["Break the armour", ["..xxx..", ".x222x.", "..xxx.."]],
  ["Open the gate", ["rx...xr", ".xxxxx.", "..xxx.."], "relay"],
  ["Time the gap", ["xx...xx", ".xxxxx.", "..xxx.."], "gate"],
];
const instructions = [
  "Move the paddle left or right. Tap to serve, then meet the ball as it returns to the near edge.",
  "The paddle's centre returns the ball straight. Its left and right edges send the ball towards that side.",
  "Use the side rails to bank the ball around the solid pier. Every brick is visible from here.",
  "Bricks with two raised marks need two hits. Their remaining mark shows what is left.",
  "Hit a diamond-marked relay brick to remove the striped gate, then clear the formation.",
  "The striped bar moves across the board. Bank around it or time a return through the gap.",
];
/** Progressive teaching boards do not count towards the thirty campaign stages. */
export function readPrismBoardLesson(index: number) {
  const entry = lessons[index];
  if (!Number.isInteger(index) || !entry) throw new TypeError("unknown-prism-board-lesson");
  return { title: entry[0], instruction: instructions[index]!, stage: author(lessonId(index), entry[1], entry[2]) };
}

/** Reuses the bounded shared recipe identity; reconstruction consumes no randomness. */
export function readPrismBoardEndless(raw: unknown): PrismEndlessRoom {
  const identity = readPrismEndlessIdentity(raw), { recipe, family, tier } = identity;
  const rows: string[] = [];
  const wide = family === "banks" || family === "relay", rowCount = wide ? 4 : 6;
  for (let r = 0; r < rowCount; r++) {
    const columns = Array.from({ length: 7 }, () => ".");
    const shift = (r + (recipe.choice & 4 ? 2 : 0)) % 7;
    for (let c = 0; c < (wide ? 6 : 4); c++) columns[(shift + c) % 7] = "x";
    rows.push((recipe.choice & 1 ? columns.reverse() : columns).join(""));
  }
  if (recipe.choice & 2) rows.reverse();
  const mechanic: Mechanic = family === "banks" ? (recipe.choice & 1 ? "right-bank" : "left-bank")
    : family === "timing" ? (tier === 2 ? "double-gate" : "gate") : family === "relay" ? "relay"
      : recipe.choice & 1 ? "counter-current" : "current";
  const stage = author(`pbe-${recipe.round}-${recipe.choice}`, rows, mechanic);
  stage.targets.forEach((target, index) => { target.health = index < tier * 6 ? 2 : 1; });
  return { ...identity, stage: parsePrismStage(stage) };
}

/** Plain review labels; final marketing identity remains a separate decision. */
export function readPrismBoardTitle(id: string): string {
  const campaign = listPrismBoardChallenges().indexOf(id);
  if (campaign >= 0) return formations[campaign]![0];
  const lesson = lessons.findIndex((_, index) => lessonId(index) === id);
  if (lesson >= 0) return lessons[lesson]![0];
  const match = /^pbe-(\d+)-([0-7])$/.exec(id);
  if (match) {
    const { family } = readPrismEndlessIdentity({ type: "prismEndlessRecipe", version: "1.0.0", round: Number(match[1]), choice: Number(match[2]) });
    return `Endless · ${family}`;
  }
  throw new TypeError("unknown-prism-board");
}

