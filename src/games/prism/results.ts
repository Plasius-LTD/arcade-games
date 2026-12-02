import type { GameSnapshot } from "@plasius/game-runtime";
import { parseRoom, type GameOutcome, type GameRoom, type RankingMetric } from "@plasius/game-multiplayer";
import { createPrismSessionRules, type PrismSessionOptions, type PrismSessionState } from "./session.js";

export interface PrismAuthorityResults {
  readonly metric: RankingMetric;
  evaluate(snapshot: GameSnapshot<PrismSessionState>): GameOutcome | null;
}

/** Private game result projection. The host supplies its synchronous committed
 * room view, never a client record. Released authority owns live fencing, ranking
 * eligibility and immutable candidate preparation; the host owns atomic storage.
 * A parsed snapshot and this outcome alone do not prove earned play history.
 */
export function createPrismAuthorityResults(options: PrismSessionOptions, readCommittedRoom: () => unknown): PrismAuthorityResults {
  if (typeof readCommittedRoom !== "function") throw new TypeError("invalid-prism-results-options");
  const rules = createPrismSessionRules(options), config = rules.initialState();
  if (config.mode === "tutorial") throw new TypeError("invalid-prism-results-options");

  function readRoom(binding?: Pick<GameRoom, "roomId" | "epoch">): GameRoom {
    try {
      const room = parseRoom(readCommittedRoom());
      if (room.state !== "active" || room.gameId !== rules.gameId || room.rulesVersion !== rules.rulesVersion
        || room.contentVersion !== rules.contentVersion || room.difficulty !== config.profile || room.assistance.length
        || room.modeId !== (config.slots.length === 1 ? "solo" : "co-op") || room.capacity !== config.slots.length
        || room.minimumPlayers !== config.slots.length || room.members.map(member => member.playerId).sort().join("\0") !== config.slots.join("\0")
        || (binding && (room.roomId !== binding.roomId || room.epoch !== binding.epoch))) throw new Error();
      return room;
    } catch { throw new TypeError("invalid-prism-result-room"); }
  }
  const initial = readRoom(), binding = { roomId: initial.roomId, epoch: initial.epoch };
  const metric: RankingMetric = Object.freeze({ id: config.mode === "endless" ? "prism-endless-points-v1"
    : `prism-campaign-${String(config.startAt).padStart(2, "0")}-points-v1`, order: "descending" });

  function evaluate(snapshot: GameSnapshot<PrismSessionState>): GameOutcome | null {
    let summary: ReturnType<typeof rules.inspect>;
    try {
      if (!snapshot || Object.keys(snapshot).sort().join() !== "state,tick"
        || !Number.isSafeInteger(snapshot.tick) || snapshot.tick < 0) throw new Error();
      const state = rules.parseState(snapshot.state);
      if (state.core && state.core.tick > snapshot.tick) throw new Error();
      summary = rules.inspect(state);
    } catch { throw new TypeError("invalid-prism-result-snapshot"); }
    if (summary.phase !== "finished" && summary.phase !== "lost") return null;
    const room = readRoom(binding);
    return { type: "gameOutcome", version: "1.0.0", players: config.slots.map(playerId =>
      room.members.find(member => member.playerId === playerId)!.left ? { playerId, outcome: "forfeited" }
        : { playerId, outcome: "finished", value: summary.score }) };
  }
  return Object.freeze({ metric, evaluate });
}
