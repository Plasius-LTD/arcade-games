import type { GeneratedGameCueId } from "@plasius/game-audio-web";
import type { PrismRuleEvent } from "./rules.js";

export interface PrismFeedbackMessage {
  key: string;
  values: { count?: number; remaining?: number };
  announce: "off" | "polite";
}
export interface PrismFeedback {
  cue: GeneratedGameCueId | null;
  messages: PrismFeedbackMessage[];
}

/** Project trusted facts from one rule step. The host owns translation, visual
 * presentation and the released cue player's activation, flags and lifecycle.
 * This function never opens an audio context or retains an event queue.
 */
export function projectPrismFeedback(events: readonly PrismRuleEvent[]): PrismFeedback {
  if (events.length > 10) throw new TypeError("invalid-prism-feedback-budget");
  let complete = false, launched = false, lives: number | undefined;
  let damaged = 0, cleared = 0, returns = 0, contacts = 0;
  const opened = new Set<string>();
  for (const event of events) {
    switch (event.kind) {
      case "complete": complete = true; break;
      case "launch": launched = true; break;
      case "drain": lives = event.lives; break;
      case "target":
        if (event.remainingHealth === 0) cleared++; else damaged++;
        event.opened.forEach(id => opened.add(id));
        break;
      case "paddle-return": returns++; break;
      case "wall": case "barrier": case "paddle-side": contacts++; break;
    }
  }
  const messages: PrismFeedbackMessage[] = [];
  const add = (suffix: string, values: PrismFeedbackMessage["values"], announce: PrismFeedbackMessage["announce"] = "off") => {
    messages.push({ key: `arcade.games.prism-breaker.feedback.${suffix}`, values, announce });
  };
  // One highest-priority transition plus five aggregate contact categories.
  if (complete) add("complete", {}, "polite");
  else if (lives !== undefined) add(lives === 0 ? "run-ended" : "life-lost", { remaining: lives }, "polite");
  else if (launched) add("launched", {});
  if (damaged) add("targets-damaged", { count: damaged });
  if (cleared) add("targets-cleared", { count: cleared });
  if (opened.size) add("relays-opened", { count: opened.size }, "polite");
  if (returns) add("returns", { count: returns });
  if (contacts) add("contacts", { count: contacts });
  const cue: GeneratedGameCueId | null = complete ? "level-clear" : lives !== undefined ? "life-loss"
    : damaged + cleared > 0 ? "brick" : launched || returns + contacts > 0 ? "bounce" : null;
  return { cue, messages };
}
