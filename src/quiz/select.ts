// The guessing game's rounds (pure): from every roster player's scored highlights, the two rounds the
// quiz shows of him, all shuffled into one list of questions. Ranked and bounded as pnpm film ranks
// (src/film/select.ts); a clip the library holds counts like any other. A player short of good rounds is
// reported in `missing`: nothing is repeated or filled in, and the caller decides what to do about it.
//
// `questions` is all the page gets. The clip key names the media file, so it says nothing of the answer:
// it is the place in the shuffled order. `picks` ties each key to its moment, for whoever makes the files.
import { byFilmRank, type Candidate } from "../film/select.ts";

export const ROUNDS_PER_PLAYER = 2;
/** config.json film.minScore as it stands; a caller with the config loaded passes loadFilm().minScore. */
export const QUIZ_MIN_SCORE = 40;

/** player: the roster's own opaque key for him (povKey, never a SteamID); demo: any key unique per demo. */
export type QuizCandidate = Candidate & { player: string; demo: string; round: number };
export type Question = { clip: string; player: string };
export type QuizSelection<T extends QuizCandidate> = {
  questions: Question[];
  /** Same order as questions. Holds the answer and the score: never for the page or a file name. */
  picks: { clip: string; moment: T }[];
  /** Roster order, only the players short of ROUNDS_PER_PLAYER, and by how many. Empty: a full quiz. */
  missing: { player: string; count: number }[];
};

/** Fisher-Yates on a copy; random returns 0 <= x < 1, as Math.random does. */
function shuffle<T>(xs: T[], random: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** roster: every player who can be guessed, those without a single candidate included. */
export function selectQuiz<T extends QuizCandidate>(roster: string[], candidates: T[], o: { minScore?: number; random?: () => number } = {}): QuizSelection<T> {
  const { minScore = QUIZ_MIN_SCORE, random = Math.random } = o;
  const ranked = candidates.filter((c) => !c.deleted && c.score >= minScore).sort(byFilmRank);
  const chosen: T[] = [];
  const missing: { player: string; count: number }[] = [];
  for (const player of new Set(roster)) {
    const rounds = new Map<string, T>(); // best first, so the first of a round is its best
    for (const c of ranked) {
      const key = JSON.stringify([c.demo, c.round]);
      if (c.player === player && !rounds.has(key)) rounds.set(key, c);
    }
    const best = [...rounds.values()].slice(0, ROUNDS_PER_PLAYER);
    chosen.push(...best);
    if (best.length < ROUNDS_PER_PLAYER) missing.push({ player, count: ROUNDS_PER_PLAYER - best.length });
  }
  const picks = shuffle(chosen, random).map((moment, i) => ({ clip: `q${i + 1}`, moment }));
  return { questions: picks.map(({ clip, moment }) => ({ clip, player: moment.player })), picks, missing };
}
