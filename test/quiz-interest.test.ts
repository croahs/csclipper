// What makes a round interesting to the guessing game, on an invented round: which events count as
// utility, movement and story, that only what the clip shows counts, and how the kinds add up.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ParsedDemo } from "../src/parse/demo.ts";
import { interest, repeats, roundContent, type Content } from "../src/quiz/interest.ts";

const T = 64;
const at = (s: number) => s * T;
/** One round of 60 s; "me" and "mate" against e1, e2. The clip shows seconds 20 to 40, with one plain kill at 30. */
const kill = (s: number, o: object = {}) => ({ tick: at(s), round: 1, attacker: "me", victim: "e1", weapon: "ak47", airborne: false, ...o });
const round = (o: object = {}) => ({
  demo: { tickrate: T, map: "de_invented" }, identity: { steamid: "me" },
  rounds: [{ n: 1, startTick: 0, freezeEndTick: at(1), endTick: at(60), winner: "T", teams: { me: "T", mate: "T", e1: "CT", e2: "CT" }, rosterChanged: false }],
  deaths: [kill(30)], hurts: [], fires: [], blinds: [], bombs: [], flicks: [], ...o,
}) as unknown as ParsedDemo;
const CLIP = { round: 1, startTick: at(20), endTick: at(40) };
const content = (o: object = {}, clip: Parameters<typeof roundContent>[1] = CLIP) => roundContent(round(o), clip);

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

test("movement: a kill in the air is whole, else the ground covered between his kills and his death", () => {
  const movement = (...deaths: object[]) => content({ deaths }).movement;
  assert.equal(movement(kill(30, { airborne: true })), 1);
  assert.equal(movement(kill(30, { attackerPos: [0, 0, 0] })), 0, "one known place is no movement");
  assert.equal(movement(kill(28, { attackerPos: [0, 0, 0] }), kill(32, { victim: "e2", attackerPos: [300, 400, 0] })), 500 / 1500);
  assert.equal(movement(kill(28, { attackerPos: [0, 0, 0] }), kill(38, { victim: "e2", attackerPos: [2000, 0, 0] })), 1, "never more than whole");
  assert.equal(movement(kill(28, { attackerPos: [0, 0, 0] }), kill(33, { attacker: "e2", victim: "me", victimPos: [0, 750, 0] })), 0.5, "up to where he died");
  assert.equal(movement(kill(28), kill(32, { victim: "e2" })), 0, "a parse from before positions were kept");
  const died = kill(30, { attacker: "e2", victim: "me", victimPos: [300, 0, 0] });
  const after = kill(33, { airborne: true, attackerPos: [3000, 0, 0] }); // his fire, with him dead
  assert.equal(movement(kill(28, { victim: "e2", attackerPos: [0, 0, 0] }), died, after), 300 / 1500, "a kill after his death is no movement");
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
