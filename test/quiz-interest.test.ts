// What makes a round interesting to the guessing game, on an invented round: which events count as
// utility, movement and story, that only what the clip shows counts, and how the kinds add up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clipSpecs } from "../src/clip/index.ts";
import { loadClipRules } from "../src/config.ts";
import { TRACK_STRIDE, type Track } from "../src/film/track.ts";
import type { ParsedDemo } from "../src/parse/demo.ts";
import { QUIZ_CLIP } from "../src/quiz/clips.ts";
import { interest, repeats, roundContent, type Content } from "../src/quiz/interest.ts";
import { loadFilmWeights, moments } from "../src/score/index.ts";

const T = 64;
const at = (s: number) => s * T;
/** One round of 60 s; "me" and "mate" against e1, e2. The clip shows seconds 20 to 40, with one plain kill at 30. */
const kill = (s: number, o: object = {}) => ({ tick: at(s), round: 1, attacker: "me", victim: "e1", weapon: "ak47", airborne: false, ...o });
const round = (o: object = {}) => ({
  demo: { tickrate: T, map: "de_invented" }, identity: { steamid: "me" },
  rounds: [{ n: 1, phase: "regular", startTick: 0, freezeEndTick: at(1), endTick: at(60), winner: "T", teams: { me: "T", mate: "T", e1: "CT", e2: "CT" }, rosterChanged: false }],
  deaths: [kill(30)], hurts: [], fires: [], blinds: [], bombs: [], flicks: [], ...o,
}) as unknown as ParsedDemo;
const CLIP = { round: 1, startTick: at(20), endTick: at(40) };
/** A track of "me" alone, four samples a second over the round: he walks along x at speed(s) units a second, and is dead from `until`. */
const track = (speed: (s: number) => number = () => 0, until = 60): Track => {
  const ticks = Array.from({ length: 60 * 4 }, (_, i) => i * 16);
  let x = 0;
  const data = ticks.flatMap((t) => { const s = t / T; if (s < until) x += speed(s) / 4; return s < until ? [Math.round(x), 0, 0, 0, 0, 1, 0] : new Array(TRACK_STRIDE).fill(0); });
  return { schema: 2, key: "", every: 16, ticks, players: ["me"], names: ["me"], data: [data] };
};
const content = (o: object = {}, clip: Parameters<typeof roundContent>[2] = CLIP, tr = track()) => roundContent(round(o), tr, clip);

test("a plain kill is a round with kills only", () => {
  assert.deepEqual(content(), { map: "de_invented", weapon: "rifle", utility: 0, movement: 0, story: 0 });
  assert.throws(() => content({}, { ...CLIP, round: 2 }), /round 2 is not in this demo/);
});

test("utility: thrown is half, an enemy blinded or hurt by it is whole", () => {
  const fire = (weapon: string, o: object = {}) => ({ tick: at(25), round: 1, player: "me", weapon, ...o });
  const blind = (o: object = {}) => ({ tick: at(26), round: 1, attacker: "me", victim: "e1", duration: 2, ...o });
  const hurt = (o: object = {}) => ({ tick: at(26), round: 1, attacker: "me", victim: "e2", dmg: 30, health: 70, weapon: "hegrenade", ...o });
  const utility = (o: object) => content(o).utility;
  assert.equal(utility({ fires: [fire("weapon_smokegrenade")] }), 0.5);
  assert.equal(utility({ fires: [fire("weapon_ak47"), fire("weapon_flashbang", { player: "mate" })] }), 0, "a gun, and a mate's flash");
  assert.equal(utility({ blinds: [blind()] }), 1);
  assert.equal(utility({ blinds: [blind({ duration: 0.4 }), blind({ victim: "mate" }), blind({ victim: "me" }), blind({ attacker: "mate" })] }), 0, "a glimpse, the wrong eyes, a mate's flash");
  assert.equal(utility({ blinds: [blind({ tick: at(31) })] }), 0, "e1 is already dead");
  assert.equal(utility({ hurts: [hurt()] }), 1);
  assert.equal(utility({ hurts: [hurt({ weapon: "inferno" })] }), 1, "his fire");
  assert.equal(utility({ hurts: [hurt({ weapon: "ak47" }), hurt({ victim: "mate" }), hurt({ attacker: "e1" })] }), 0);
});

test("movement: a kill in the air is whole, else his average speed while alive in the clip", () => {
  const movement = (tr: Track, ...deaths: object[]) => Math.round(content({ deaths }, CLIP, tr).movement * 100) / 100;
  assert.equal(movement(track(), kill(30, { airborne: true })), 1);
  assert.equal(movement(track(), kill(30)), 0, "he stood still");
  assert.equal(movement(track(() => 72), kill(30)), 0, "a creep is no movement");
  assert.equal(movement(track(() => 124), kill(30)), 0.49);
  assert.equal(movement(track(() => 240), kill(30)), 1, "never more than whole");
  assert.equal(movement(track((s) => (s > 20 && s <= 40 ? 0 : 240)), kill(30)), 0, "he ran only outside the clip");
  assert.equal(movement(track(() => 124, 30), kill(28), kill(30, { attacker: "e2", victim: "me" })), 0.49, "his death ends it, and is no leap to where the dead stand");
  assert.equal(movement(track(() => 0, 30), kill(28), kill(30, { attacker: "e2", victim: "me" }), kill(33, { victim: "e2", airborne: true })), 0, "a kill after his death is no movement");
  assert.throws(() => content({}, CLIP, { ...track(), players: ["mate"] }), /not in this demo's track/);
});

test("story: a clutch he kills in, or his own plant or defuse", () => {
  const clutch = (s: number) => ({ ...CLIP, clutch: { vs: 2, won: false, fromTick: at(s) } });
  assert.equal(content({}, clutch(29)).story, 1);
  assert.equal(content({}, clutch(31)).story, 0, "last alive, and nothing more came of it");
  const bomb = (player: string) => ({ bombs: [{ tick: at(35), round: 1, player, kind: "planted" }] });
  assert.equal(content(bomb("me")).story, 1);
  assert.equal(content(bomb("mate")).story, 0);
});

test("only what the clip shows counts, and nothing after the round's end", () => {
  const events = (s: number) => ({
    fires: [{ tick: at(s), round: 1, player: "me", weapon: "weapon_hegrenade" }],
    blinds: [{ tick: at(s), round: 1, attacker: "me", victim: "e2", duration: 3 }],
    bombs: [{ tick: at(s), round: 1, player: "me", kind: "defused" }],
  });
  const seen = (s: number, clip = CLIP) => { const c = content(events(s), clip); return c.utility + c.story; };
  assert.deepEqual([19, 20, 40, 41].map((s) => seen(s)), [0, 2, 2, 0]);
  assert.equal(seen(62, { ...CLIP, endTick: at(65) }), 0);
});

test("a quiz clip starts 12 s before the fight, so what he did on the way there is in it; other clips stay as they are", () => {
  const w = loadFilmWeights(), rules = loadClipRules();
  const spec = (o: object, extra: object = {}) => {
    const p = { ...round(o), demo: { ...round().demo, sha256: "a".repeat(64), playbackTicks: at(100) } } as ParsedDemo;
    return clipSpecs(p, moments(p, w), w, { ...rules, ...extra })[0];
  };
  const flash = { fires: [{ tick: at(20), round: 1, player: "me", weapon: "weapon_flashbang" }] };
  const film = spec(flash), quiz = spec(flash, QUIZ_CLIP);
  assert.deepEqual([film.startTick, quiz.startTick, quiz.endTick - film.endTick], [at(26), at(18), 0]);
  assert.deepEqual(quiz.windows.map((x) => x.startTick / T), [18], "no fast-forward on the way there");
  const ranThere = track((s) => (s < 26 ? 240 : 0));
  assert.deepEqual([film, quiz].map((x) => content(flash, x, ranThere)).map((c) => [c.utility, c.movement > 0]), [[0, false], [0.5, true]]);
  assert.notEqual(quiz.id, film.id);
  // A kill 5 s after the freeze end (at 1 s): the quiz clip starts when he can move.
  assert.equal(spec({ deaths: [kill(6)] }, QUIZ_CLIP).startTick, at(1));
  assert.deepEqual([spec({ deaths: [kill(3)] }).startTick, rules.leadInSeconds], [0, 4], "the film's clip still goes into the freeze time");
});

test("the weapon is the one most of his kills in the clip were made with", () => {
  assert.equal(content({ deaths: [kill(28), kill(30, { victim: "e2", weapon: "awp" }), kill(32, { victim: "e3", weapon: "awp" })],
    rounds: [{ ...round().rounds[0], teams: { me: "T", e1: "CT", e2: "CT", e3: "CT" } }] }).weapon, "awp");
});

const PLAIN: Content = { map: "m", weapon: "rifle", utility: 0, movement: 0, story: 0 };
const points = (score: number, o: Partial<Content> = {}) => interest({ score, content: { ...PLAIN, ...o } });

test("several kinds beat one kind; kills alone can still be good", () => {
  assert.ok(points(70, { utility: 0.5 }) > points(70), "the same kills with a grenade");
  assert.ok(points(40, { utility: 1, movement: 0.5 }) > points(118), "2 kills with a flash and a run, against a plain ace");
  assert.ok(points(150) > points(10, { utility: 1 }), "a great round of kills, against one kill and a flash");
  assert.ok(points(90) > points(60));
  assert.equal(points(300), points(200), "kills stop paying at two points");
  assert.equal(points(-5), 0);
});

test("a repeat costs the same for map, weapon and kinds of content", () => {
  const like = (o: Partial<Content>) => repeats({ score: 50, content: { ...PLAIN, ...o } }, { score: 90, content: PLAIN });
  assert.equal(like({}), 0.75);
  assert.deepEqual([like({ map: "n" }), like({ weapon: "awp" }), like({ story: 1 })], [0.5, 0.5, 0.5]);
  assert.equal(like({ movement: 0.2 }), 0.75, "a few steps are not another kind of round");
  assert.equal(like({ map: "n", weapon: "awp", utility: 1 }), 0);
  const second = (o: Partial<Content>) => repeats({ score: 80, content: { ...PLAIN, ...o } }, { score: 90, content: { ...PLAIN, utility: 1, movement: 1 } });
  assert.deepEqual([second({ utility: 1, movement: 0.5 }), second({ utility: 1, movement: 0.49 }), second({})], [0.75, 0.75, 0.75], "less of the same is not another kind");
  assert.equal(second({ utility: 1, story: 1 }), 0.5);
});
