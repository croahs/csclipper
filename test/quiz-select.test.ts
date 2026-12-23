// The guessing game's picker on made-up highlights: two rounds per player, the most interesting ones and unlike each other, who is short, the shuffle.
// No demo, no launch, no SteamID.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Content } from "../src/quiz/interest.ts";
import { ROUNDS_PER_PLAYER, selectQuiz, type QuizCandidate } from "../src/quiz/select.ts";
import { FULL, NAMES, ROSTER, SHORT, type Row } from "./fixtures/quiz.ts";

/** A small seeded generator (mulberry32), so a shuffle can be repeated. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
/** A round with nothing but its kills. */
const PLAIN: Content = { map: "m", weapon: "rifle", utility: 0, movement: 0, story: 0 };
const c = (player: string, score: number, o: Partial<QuizCandidate> = {}): QuizCandidate => ({ player, score, demo: "d0", demoOrder: 0, round: 1, startTick: 100, content: PLAIN, ...o });
const table = (rows: Row[], sel: ReturnType<typeof selectQuiz<Row>>) => {
  const clipOf = new Map(sel.picks.map((p) => [p.moment, p.clip]));
  return rows.map((r) => [NAMES[r.player].padEnd(5), String(r.score).padStart(5), `${r.demo} r${r.round}`.padEnd(12), r.expect.padEnd(10), (clipOf.get(r) ?? "-").padEnd(4), r.what].join(" "));
};

test("six players: 12 questions, two rounds each, exactly the rows marked picked", (t) => {
  const sel = selectQuiz(ROSTER, FULL, { random: seeded(7) });
  for (const line of table(FULL, sel)) t.diagnostic(line);
  t.diagnostic(`play order: ${sel.questions.map((q) => `${q.clip}=${NAMES[q.player]}`).join(" ")}`);
  assert.equal(sel.questions.length, 12);
  for (const p of ROSTER) assert.equal(sel.questions.filter((q) => q.player === p).length, 2, NAMES[p]);
  assert.deepEqual(new Set(sel.picks.map((p) => p.moment)), new Set(FULL.filter((r) => r.expect === "picked")));
  assert.deepEqual(sel.missing, []);
});

test("a short player is reported and nobody's round is repeated to fill the gap", (t) => {
  const sel = selectQuiz(ROSTER, SHORT, { random: seeded(7) });
  for (const line of table(SHORT, sel)) t.diagnostic(line);
  t.diagnostic(`missing: ${sel.missing.map((m) => `${NAMES[m.player]} ${m.count}`).join(", ")}`);
  assert.deepEqual(sel.missing, [{ player: "k96", count: 1 }, { player: "k14", count: 2 }]);
  assert.equal(sel.questions.length, 9);
  assert.equal(new Set(sel.picks.map((p) => p.moment)).size, 9);
});

test("other sizes: N players give 2N questions; nobody, no candidates and a key listed twice", () => {
  for (const n of [1, 2, 3, 9]) {
    const roster = Array.from({ length: n }, (_, i) => `p${i}`);
    const sel = selectQuiz(roster, roster.flatMap((p) => [1, 2, 3].map((round) => c(p, 50 + round, { round }))));
    assert.equal(sel.questions.length, n * ROUNDS_PER_PLAYER);
    assert.deepEqual(sel.missing, []);
  }
  assert.deepEqual(selectQuiz([], [c("a", 90)]), { questions: [], picks: [], missing: [] });
  assert.deepEqual(selectQuiz(["a", "b"], []).missing, [{ player: "a", count: 2 }, { player: "b", count: 2 }]);
  assert.equal(selectQuiz(["a", "a"], [c("a", 90), c("a", 80, { round: 2 }), c("a", 70, { round: 3 })]).questions.length, 2);
});

test("no lower bound: one weak kill is a round; a player outside the roster is never shown", () => {
  const sel = selectQuiz(["none", "one"], [c("one", 5), c("stranger", 200)]);
  assert.deepEqual(sel.questions, [{ clip: "q1", player: "one" }]);
  assert.deepEqual(sel.missing, [{ player: "none", count: 2 }, { player: "one", count: 1 }]);
});

const taken = (xs: QuizCandidate[]) => new Set(selectQuiz(["a"], xs).picks.map((p) => p.moment));

test("the more interesting round goes before the higher score", () => {
  const ace = c("a", 118), four = c("a", 90, { round: 2 }), mixed = c("a", 45, { round: 3, content: { ...PLAIN, utility: 1, movement: 0.5 } });
  assert.deepEqual(taken([ace, four, mixed]), new Set([mixed, ace]));
});

test("the second round is one unlike the first, unless the like one is clearly more interesting", () => {
  const first = c("a", 150), same = c("a", 90, { round: 2 }), unlike = c("a", 60, { round: 3, demo: "d1", demoOrder: 1, content: { ...PLAIN, map: "n", weapon: "awp" } });
  assert.deepEqual(taken([first, same, unlike]), new Set([first, unlike]), "0.9 less three repeats, against 0.6 less one");
  const better = c("a", 140, { round: 4 });
  assert.deepEqual(taken([first, better, unlike]), new Set([first, better]));
});

test("ties: the demo registered first, then the earlier start, whatever order they come in", () => {
  const late = c("a", 70, { demo: "d1", demoOrder: 1, round: 1, startTick: 10 });
  const second = c("a", 70, { round: 9, startTick: 900 }), first = c("a", 70, { round: 2, startTick: 200 });
  assert.deepEqual(taken([late, second, first]), new Set([first, second]));
  assert.deepEqual(taken([first, late, second]), new Set([first, second]));
  // 0.7 less two repeats and 0.45 less one are both 0.2, but not in floating point.
  const top = c("a", 150), rifle = c("a", 70, { round: 2, content: { ...PLAIN, map: "n" } }), awp = c("a", 45, { round: 3, content: { ...PLAIN, map: "n", weapon: "awp" } });
  assert.deepEqual(taken([top, awp, rifle]), new Set([top, rifle]));
  // 0.7 + 0.2 and 0.4 + 0.5 are the same points, but not in floating point.
  const kills = c("a", 70, { content: { ...PLAIN, movement: 0.2 } }), smoke = c("a", 40, { content: { ...PLAIN, utility: 0.5 } });
  assert.deepEqual(taken([smoke, kills]), new Set([kills]), "one round, two clips: the higher score");
  const middle = c("a", 70, { round: 5, startTick: 500 }); // one demo, three tied, the latest given first
  assert.deepEqual(taken([second, middle, first]), new Set([first, middle]));
});

test("one round counts once per demo: its most interesting clip; the same number in another demo is another round", () => {
  const best = c("a", 90), worse = c("a", 80), other = c("a", 60, { demo: "d1", demoOrder: 1 });
  assert.deepEqual(taken([worse, best, other]), new Set([best, other]));
  const only = selectQuiz(["a"], [worse, best]);
  assert.deepEqual([only.picks.map((p) => p.moment), only.missing], [[best], [{ player: "a", count: 1 }]]);
});

test("two players' highlights of the same round are two questions", () => {
  assert.equal(selectQuiz(["a", "b"], [c("a", 90), c("b", 80)]).questions.length, 2);
});

test("held counts like any other; deleted never does", () => {
  const held = c("a", 50, { held: { no: 3 } }), low = c("a", 25, { round: 3 });
  const gone = c("a", 99, { round: 2, deleted: true }), heldGone = c("a", 98, { round: 4, held: {}, deleted: true });
  assert.deepEqual(taken([gone, heldGone, held, low]), new Set([held, low]));
  const spare = c("a", 60, { round: 2 }); // the round's best clip is deleted: its next one stands in
  assert.deepEqual(taken([gone, spare]), new Set([spare]));
});

test("the shuffle follows the given randomness, mixes the players and leaves its input alone", () => {
  const order = (seed: number) => selectQuiz(ROSTER, FULL, { random: seeded(seed) }).questions.map((q) => q.player).join();
  const before = [...FULL];
  assert.equal(order(7), order(7));
  assert.ok(new Set([1, 2, 3, 4, 5].map(order)).size > 1);
  assert.deepEqual(FULL, before);
  // Every player comes first in some shuffle: the order says nothing of the roster or the score.
  assert.equal(new Set(Array.from({ length: 200 }, (_, s) => order(s).split(",")[0])).size, 6);
  // Single clips move, not a player's two as a block.
  const split = order(7).split(",");
  assert.ok(ROSTER.some((p) => split.lastIndexOf(p) - split.indexOf(p) > 1));
});

test("the page's list holds clip and player only, and the clip key is just the place in the order", () => {
  const { questions, picks } = selectQuiz(ROSTER, FULL, { random: seeded(3) });
  for (const q of questions) assert.deepEqual(Object.keys(q), ["clip", "player"]);
  assert.deepEqual(questions.map((q) => q.clip), questions.map((_, i) => `q${i + 1}`));
  assert.deepEqual(picks.map((p) => [p.clip, p.moment.player]), questions.map((q) => [q.clip, q.player]));
});
