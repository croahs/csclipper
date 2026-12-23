// The guessing game's candidates from a real demo: the rounds pnpm film would rank for a player, with film
// weights, but on longer clips. A film clip starts just before the shooting; what a player is known by, his
// grenades and the way he moves, mostly comes earlier. The clip's id follows its span: when the freeze end
// cuts both clips at the same tick it is the film clip's id too, so quiz takes need their own file names.
import type { ClipSpec } from "../clip/index.ts";
import { buildMoments } from "../clip/moments.ts";
import type { ClipRules } from "../config.ts";
import { sampleTrack } from "../film/track.ts";
import { roundContent } from "./interest.ts";
import type { QuizCandidate } from "./select.ts";

/**
 * Seconds before the engagement start (config.json has 4 for every other clip): 12 to 17 s before the first
 * kill, never into freeze time. Of the grenades thrown before the first kill in 288 real rounds, the film's
 * clips hold about 9 % and a start 15 s before it 39 %, for a median clip of 20 s against 12.
 */
export const QUIZ_CLIP: Partial<ClipRules> = { leadInSeconds: 12, afterFreeze: true };

/** One player's candidates from one demo. player: his key in the quiz's name map. Whether a clip is held or deleted is the caller's to add. */
export async function quizCandidates(demo: string, pov: string, mainPov: string, o: { player: string; demoOrder: number }): Promise<(QuizCandidate & { spec: ClipSpec })[]> {
  const { parsed, specs } = await buildMoments(demo, pov, QUIZ_CLIP, mainPov, "film");
  const track = sampleTrack(demo, parsed);
  return specs.map((spec) => ({
    ...o, demo: parsed.demo.sha256, score: spec.score, round: spec.round, startTick: spec.startTick,
    content: roundContent(parsed, track, spec), spec,
  }));
}
