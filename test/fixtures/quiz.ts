// Made-up scored highlights for the guessing game's picker: six invented players, no real demo or
// SteamID. `expect` is written by hand: what should happen to the row, and why.
import type { QuizCandidate } from "../../src/quiz/select.ts";

export type Row = QuizCandidate & { what: string; expect: "picked" | "third" | "deleted" | "low" | "same round" };

/** Opaque key → invented name, in roster order. */
export const NAMES: Record<string, string> = { k71: "Ada", k08: "Bo", k55: "Cleo", k32: "Dag", k96: "Eli", k14: "Fia" };
export const ROSTER = Object.keys(NAMES);

const DEMOS = ["mirage", "inferno", "nuke"];
const row = (player: string, score: number, demo: number, round: number, what: string, expect: Row["expect"], o: Partial<Row> = {}): Row =>
  ({ player, score, demo: DEMOS[demo], demoOrder: demo, round, startTick: round * 10_000, what, expect, ...o });

export const FULL: Row[] = [
  row("k71", 118, 0, 7, "ace with the AK", "picked"),
  row("k71", 96, 1, 7, "4 kills, 1v2 won", "picked"), // round 7 again, another demo
  row("k71", 88, 0, 12, "3 quick headshots", "third"),
  row("k08", 104, 1, 3, "4 kills with the AWP", "picked"),
  row("k08", 91, 1, 3, "same round, cut shorter", "same round"),
  row("k08", 62, 2, 18, "3 kills on the site", "picked"),
  row("k55", 130, 0, 21, "ace, 1v3 won", "deleted", { deleted: true }),
  row("k55", 84, 2, 9, "3 kills, one through smoke", "picked", { held: { no: 12 } }),
  row("k55", 71, 0, 2, "pistol round, 3 kills", "picked"),
  row("k32", 77, 0, 15, "1v2 won", "picked"),
  row("k32", 77, 2, 4, "3 kills with the Deagle", "picked"), // three tied at 77: the first two demos registered win...
  row("k32", 77, 2, 11, "3 kills, slow round", "third"), // ...then the earlier start
  row("k96", 58, 1, 20, "2 kills in the air", "picked"),
  row("k96", 40, 2, 6, "exactly at the bound", "picked"),
  row("k96", 39.9, 0, 5, "just under the bound", "low"),
  row("k14", 109, 2, 13, "4 kills, 1v1 won", "picked"),
  row("k14", 66, 1, 16, "3 kills with the MP9", "picked"),
  row("k14", 31, 0, 1, "one pistol kill", "low"),
];

/** The same players with too little to show of two: Eli has one good round, Fia none. */
export const SHORT: Row[] = FULL.filter((c) => c.player !== "k14" || c.score < 40).filter((c) => c.player !== "k96" || c.score !== 40);
