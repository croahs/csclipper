// Made-up scored highlights for the guessing game's picker: six invented players, no real demo or
// SteamID. `expect` is written by hand: what should happen to the row, and why.
import type { Content } from "../../src/quiz/interest.ts";
import type { QuizCandidate } from "../../src/quiz/select.ts";

export type Row = QuizCandidate & { what: string; expect: "picked" | "less" | "alike" | "deleted" | "same round" };

/** Opaque key → invented name, in roster order. */
export const NAMES: Record<string, string> = { k71: "Ada", k08: "Bo", k55: "Cleo", k32: "Dag", k96: "Eli", k14: "Fia" };
export const ROSTER = Object.keys(NAMES);

const DEMOS = ["mirage", "inferno", "nuke"];
const row = (player: string, score: number, demo: number, round: number, what: string, expect: Row["expect"], content: Partial<Content> = {}, o: Partial<Row> = {}): Row =>
  ({ player, score, demo: DEMOS[demo], demoOrder: demo, round, startTick: round * 10_000, what, expect, ...o,
    content: { map: DEMOS[demo], weapon: "rifle", utility: 0, movement: 0, story: 0, ...content } });

export const FULL: Row[] = [
  row("k71", 118, 0, 7, "ace with the AK, nothing else", "less"),
  row("k71", 96, 1, 7, "4 kills, 1v2 won", "picked", { story: 1 }), // round 7 again, another demo
  row("k71", 88, 0, 12, "3 kills off his own flash, on the run", "picked", { utility: 1, movement: 1 }),
  row("k08", 104, 1, 3, "4 kills with the AWP", "picked", { weapon: "awp" }),
  row("k08", 91, 1, 3, "same round, cut shorter", "same round", { weapon: "awp" }),
  row("k08", 62, 2, 18, "3 kills, a smoke, some ground covered", "picked", { utility: 0.5, movement: 0.6 }),
  row("k55", 130, 0, 21, "ace, 1v3 won", "deleted", { story: 1 }, { deleted: true }),
  row("k55", 84, 2, 9, "3 kills, his nade hit two", "picked", { utility: 1 }, { held: { no: 12 } }),
  row("k55", 71, 0, 2, "pistol round, 3 kills", "picked", { weapon: "pistol" }),
  row("k32", 77, 0, 15, "3 rifle kills", "picked"), // three tied at 77: the demo registered first...
  row("k32", 77, 2, 4, "3 rifle kills again", "alike"), // ...then not the next in line, but the one unlike the first
  row("k32", 77, 2, 11, "3 kills with the Deagle", "picked", { weapon: "deagle" }),
  row("k96", 58, 1, 20, "2 kills in the air", "picked", { movement: 1 }),
  row("k96", 45, 0, 5, "2 plain kills", "less"),
  row("k96", 12, 2, 6, "1 kill, two blinded first", "picked", { utility: 1 }),
  row("k14", 109, 2, 13, "4 kills, 1v1 won", "picked", { story: 1 }),
  row("k14", 10, 0, 1, "one pistol kill, all he has left", "picked", { weapon: "pistol" }),
];

/** The same players with too little to show of two: Eli has one round, Fia none. */
export const SHORT: Row[] = FULL.filter((c) => c.player !== "k14" && (c.player !== "k96" || c.score === 58));
