// The guessing game's data and page writer (src/quiz/page.ts), and the picker joined to it. The test clips
// need FFmpeg and are made by pnpm quiz.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { quizNames, writeQuizPage } from "../src/quiz/page.ts";
import { quizRounds } from "../src/quiz/select.ts";
import { testCandidates } from "../src/quiz/test-clips.ts";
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
