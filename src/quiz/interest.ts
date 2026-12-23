// How interesting a round is to watch and to know a player by (pure): the guessing game's own measure,
// apart from the film's (PLAN.md §7). Four kinds of content, each worth points, added up: kills (by the
// film score), utility, movement, and the round's story (a clutch, the bomb). So several kinds beat one,
// and a round with only kills still ranks by how good they are. Everything is read from the
// parse and the track as they are, and only from the ticks the clip shows.
import type { ClipSpec } from "../clip/index.ts";
import { sampleAt, type Track } from "../film/track.ts";
import type { ParsedDemo } from "../parse/demo.ts";
import { bareWeapon } from "../parse/demo.ts";
import { povKills, weaponClass, type WeaponClass } from "../score/index.ts";

/** The film score worth one point: a strong film round (a quick 3k) lands about here. */
const KILLS_POINT = 100;
/** The most kills alone can give; every other kind gives at most 1. */
const KILLS_MAX = 2;
/** A grenade he threw with no effect the parse can show (every smoke); one that hit or blinded an enemy gives 1. */
const THROWN = 0.5;
/** An enemy blinded this long was blinded to effect; shorter is a glimpse. */
const BLIND_SECONDS = 1;
/**
 * His average ground speed while alive in the clip, in game units a second: nothing up to SLOW, the full
 * point from FAST. Of 288 real rounds, from 15 s before the first kill, a quarter were under 91 and a tenth
 * over 180.
 */
const SLOW = 75, FAST = 175;
/** A kind worth this much is one the viewer notices, when two rounds are compared. */
const NOTICED = 0.5;
/** Taken from a player's second round for each thing it repeats from his first: map, weapon, kinds of content. */
const REPEAT = 0.25;

/** What a round shows besides its film score. utility, movement and story: 0 to 1. */
export type Content = { map: string; weapon: WeaponClass; utility: number; movement: number; story: number };
/** A scored round with its content. */
export type Watchable = { score: number; content: Content };

const GRENADE = /^(hegrenade|flashbang|smokegrenade|molotov|incgrenade|decoy)$/;
const GRENADE_DAMAGE = /^(hegrenade|molotov|incgrenade|inferno)$/;

/** The content of the POV's round between the clip's first and last tick, up to the round's end. */
export function roundContent(p: ParsedDemo, track: Track, clip: Pick<ClipSpec, "round" | "startTick" | "endTick" | "clutch">): Content {
  const r = p.rounds.find((x) => x.n === clip.round);
  if (!r) throw new Error(`round ${clip.round} is not in this demo`);
  const me = p.identity.steamid;
  const shown = (x: { round: number; tick: number }) => x.round === r.n && x.tick >= clip.startTick && x.tick <= Math.min(clip.endTick, r.endTick);
  const enemy = (id: string) => !!r.teams[id] && r.teams[id] !== r.teams[me];
  const kills = povKills(p, r).filter(shown);
  const diedBefore = (id: string, tick: number) => p.deaths.some((d) => d.round === r.n && d.victim === id && d.tick < tick);

  const effect = p.blinds.some((b) => shown(b) && b.attacker === me && enemy(b.victim) && b.duration >= BLIND_SECONDS && !diedBefore(b.victim, b.tick))
    || p.hurts.some((h) => shown(h) && h.attacker === me && enemy(h.victim) && GRENADE_DAMAGE.test(bareWeapon(h.weapon)));
  const thrown = p.fires.some((f) => shown(f) && f.player === me && GRENADE.test(bareWeapon(f.weapon)));

  // Movement: a kill in the air, or how fast he moved over the clip, from the track's samples (four a
  // second: his path, not his jumps). A kill after his death (his grenade, his fire) is no movement of his.
  const death = p.deaths.find((d) => d.round === r.n && d.victim === me);
  const airborne = kills.some((k) => k.airborne && (!death || k.tick <= death.tick));
  const speed = averageSpeed(track, me, p.demo.tickrate, clip.startTick, Math.min(clip.endTick, r.endTick));

  // Story: last one alive and still killing, or his own plant or defuse.
  const from = clip.clutch?.fromTick;
  const clutch = from !== undefined && kills.some((k) => k.tick >= from);
  const bomb = p.bombs.some((b) => shown(b) && b.player === me);

  const byWeapon = new Map<WeaponClass, number>();
  for (const k of kills) byWeapon.set(weaponClass(k.weapon), (byWeapon.get(weaponClass(k.weapon)) ?? 0) + 1);
  return {
    map: p.demo.map,
    weapon: [...byWeapon].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "other",
    utility: effect ? 1 : thrown ? THROWN : 0,
    movement: airborne ? 1 : Math.min(1, Math.max(0, (speed - SLOW) / (FAST - SLOW))),
    story: clutch || bomb ? 1 : 0,
  };
}

/** Game units a second over the ground between two ticks, over the time he was alive in them; 0 with fewer than two samples. */
function averageSpeed(track: Track, steamid: string, tickrate: number, from: number, to: number): number {
  const player = track.players.indexOf(steamid);
  if (player < 0) throw new Error("the POV is not in this demo's track");
  let units = 0, ticks = 0;
  for (let i = 1; i < track.ticks.length; i++) {
    if (track.ticks[i - 1] < from || track.ticks[i] > to) continue;
    const a = sampleAt(track, player, i - 1), b = sampleAt(track, player, i);
    if (!a.alive || !b.alive) continue;
    units += Math.hypot(b.X - a.X, b.Y - a.Y);
    ticks += track.ticks[i] - track.ticks[i - 1];
  }
  return ticks ? (units / ticks) * tickrate : 0;
}

/** A round's points, 0 to 5, rounded so that equal sums compare equal. */
export const interest = ({ score, content: c }: Watchable) =>
  Math.round((Math.min(KILLS_MAX, Math.max(0, score / KILLS_POINT)) + c.utility + c.movement + c.story) * 1e6) / 1e6;

const kinds = (c: Content) => [c.utility, c.movement, c.story].map((x) => x >= NOTICED);

/**
 * The points a round loses for being like one the quiz already shows of the same player. Its kinds of
 * content repeat unless it has one the other lacks, so having less in it never spares a round the loss.
 */
export const repeats = ({ content: a }: Watchable, { content: b }: Watchable) =>
  REPEAT * [a.map === b.map, a.weapon === b.weapon, kinds(a).every((has, i) => !has || kinds(b)[i])].filter(Boolean).length;
