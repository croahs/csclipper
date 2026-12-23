// The guessing game's data and page writer (src/quiz/page.ts), and the picker joined to it, and the swap of
// one quiz for the next (src/quiz/test-clips.ts) with small files for clips: the real ones need FFmpeg.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { quizNames, writeQuizPage } from "../src/quiz/page.ts";
import { quizRounds } from "../src/quiz/select.ts";
import { testCandidates, writeTestQuiz } from "../src/quiz/test-clips.ts";
import { FULL, NAMES, SHORT } from "./fixtures/quiz.ts";

const root = mkdtempSync(path.join(tmpdir(), "croclip-quiz-"));
after(() => rmSync(root, { recursive: true, force: true }));
const tmp = () => mkdtempSync(path.join(root, "q-"));
const inlined = (file: string) => JSON.parse(readFileSync(file, "utf8").match(/^const QUIZ = (.*);$/m)![1]);

test("names: roster order, a placeholder where there is no nickname, at least one player", () => {
  assert.deepEqual([...quizNames(3, [{ nickname: "zed" }, {}, { nickname: "abe" }])], [["p1", "zed"], ["p2", "Spiller 2"], ["p3", "abe"]]);
  assert.equal(quizNames(6).size, 6);
  for (const n of [0, -1, 1.5, NaN]) assert.throws(() => quizNames(n), /at least one player/);
});

test("the page: any keys in map order, only clip and player of an item, a name that cannot end the script", () => {
  const dir = tmp();
  const names = new Map([["9", "</script><b>x"], ["2", "$& Bø"]]);
  const items = [{ clip: "a.webm", player: "2", source: "demo 7" }, { clip: "b.webm", player: "9" }];
  const file = writeQuizPage(items, names, { dir });
  assert.deepEqual(readdirSync(dir), ["index.html"]);
  assert.deepEqual(inlined(file), { test: false, names: [...names], items: [{ clip: "a.webm", player: "2" }, { clip: "b.webm", player: "9" }] });
  assert.equal(readFileSync(file, "utf8").match(/<\/script>/g)!.length, 1);
  assert.equal(inlined(writeQuizPage(items, names, { dir, test: true })).test, true);
});

test("the page is not written with no clips, an unnamed player or a SteamID64", () => {
  const dir = tmp(), names = quizNames(1);
  assert.throws(() => writeQuizPage([], names, { dir }), /at least one clip/);
  assert.throws(() => writeQuizPage([{ clip: "a.webm", player: "p2" }], names, { dir }), /clip 1: its player has no name/);
  const id = `7656${"1".repeat(13)}`;
  assert.throws(() => writeQuizPage([{ clip: "a.webm", player: id }], new Map([[id, "x"]]), { dir }), (e: Error) => /SteamID64/.test(e.message) && !e.message.includes(id));
  assert.deepEqual(readdirSync(dir), []);
});

test("picker to page: two questions per name, and nothing of the round behind them", () => {
  const names = new Map(Object.entries(NAMES));
  const { questions, picks } = quizRounds(names, FULL);
  const data = inlined(writeQuizPage(questions, names, { dir: tmp() }));
  assert.deepEqual(Object.keys(data).sort(), ["items", "names", "test"]);
  assert.deepEqual(data.names, [...names]);
  assert.deepEqual(data.items, picks.map(({ clip, moment }) => ({ clip, player: moment.player })));
  for (const key of names.keys()) assert.equal(data.items.filter((it: { player: string }) => it.player === key).length, 2);
});

test("a player short of good rounds: no quiz, and the error names who and how many", () => {
  const names = new Map(Object.entries(NAMES));
  assert.throws(() => quizRounds(names, SHORT), { message: "no quiz written, every player needs 2 rounds scoring 40 or more: Eli lacks 1, Fia lacks 2" });
  assert.throws(() => quizRounds(names, FULL, { minScore: 60 }), /scoring 60 or more: Eli lacks 2$/);
});

test("pnpm quiz's made-up rounds fill a quiz of any size", () => {
  for (const n of [1, 3, 6, 9]) {
    const names = quizNames(n);
    assert.equal(quizRounds(names, testCandidates(names)).questions.length, 2 * n);
  }
});

// One quiz in a folder: which run made each clip its page asks for.
const names2 = quizNames(2);
const questions2 = quizRounds(names2, testCandidates(names2)).questions;
const encodeAs = (run: string) => (file: string) => writeFileSync(file, run);
const clipsOf = (dir: string): string[] => inlined(path.join(dir, "index.html")).items.map((it: { clip: string }) => it.clip);
const contents = (dir: string) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, readFileSync(path.join(dir, f), "utf8")]));

test("a new quiz replaces the old one, clips and all, also when it is smaller", () => {
  const dir = tmp(), names = quizNames(1);
  writeTestQuiz(questions2, names2, dir, encodeAs("old"));
  writeTestQuiz(quizRounds(names, testCandidates(names)).questions, names, dir, encodeAs("new"));
  assert.equal(clipsOf(dir).length, 2);
  assert.deepEqual(readdirSync(dir).sort(), [...clipsOf(dir), "index.html"].sort());
  for (const clip of clipsOf(dir)) assert.equal(readFileSync(path.join(dir, clip), "utf8"), "new");
});

const encodeUntilFull = () => { let made = 0; return (file: string) => { writeFileSync(file, "new"); if (++made === 3) throw new Error("disk full"); }; };
for (const [what, run, error] of [
  ["there are no questions", (dir: string) => writeTestQuiz([], names2, dir, encodeAs("new")), /at least one clip/],
  ["the page is refused", (dir: string) => writeTestQuiz(questions2, quizNames(1), dir, encodeAs("new")), /its player has no name/],
  ["an encode fails", (dir: string) => writeTestQuiz(questions2, names2, dir, encodeUntilFull()), /disk full/],
] as const) test(`the old quiz is left as it was when ${what}`, () => {
  const dir = tmp();
  writeTestQuiz(questions2, names2, dir, encodeAs("old"));
  const before = contents(dir);
  assert.throws(() => run(dir), error);
  assert.deepEqual(contents(dir), before);
});

test("an old clip that cannot be removed never costs a quiz: the new one stands whole", () => {
  const dir = tmp();
  writeTestQuiz(questions2, names2, dir, encodeAs("old"));
  // A folder stands in for a clip Windows holds open: removing it as a file throws.
  const stuck = clipsOf(dir)[1];
  rmSync(path.join(dir, stuck));
  mkdirSync(path.join(dir, stuck));
  writeTestQuiz(questions2, names2, dir, encodeAs("new"));
  for (const clip of clipsOf(dir)) assert.equal(readFileSync(path.join(dir, clip), "utf8"), "new");
});

test("a run that finishes while another is still encoding leaves that one's clips alone", () => {
  const dir = tmp();
  let made = 0;
  writeTestQuiz(questions2, names2, dir, (file) => {
    writeFileSync(file, "slow");
    if (++made === 2) writeTestQuiz(questions2, names2, dir, encodeAs("quick"));
  });
  for (const clip of clipsOf(dir)) assert.equal(readFileSync(path.join(dir, clip), "utf8"), "slow");
  assert.equal(readdirSync(dir).length, questions2.length + 1);
});
