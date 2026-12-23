// The guessing game's rounds (pure): from every roster player's highlights, the two rounds the quiz
// shows of him, all shuffled into one list of questions. His first is his most interesting one
// (interest.ts), his second the most interesting after what it repeats from the first is taken off. No
// lower bound: any round with a kill can be shown. A clip the library holds counts like any other. A
// player short of rounds is reported in `missing`: nothing is repeated or filled in. `quizRounds` is the
// way in for a command: it decides what a short player means for the quiz.
//
// `questions` is all the page gets. The clip key names the media file, so it says nothing of the answer:
// it is the place in the shuffled order. `picks` ties each key to its moment, for whoever makes the files.
import { byFilmRank, type Candidate } from "../film/select.ts";
import { interest, repeats, type Content } from "./interest.ts";
import type { QuizNames } from "./page.ts";

export const ROUNDS_PER_PLAYER = 2;

/**
 * player: his key in the quiz's name map (opaque, never a SteamID); demo: any key unique per demo; score:
 * the film's; content: roundContent of his own parse.
 */
export type QuizCandidate = Candidate & { player: string; demo: string; round: number; content: Content };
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
export function selectQuiz<T extends QuizCandidate>(roster: string[], candidates: T[], o: { random?: () => number } = {}): QuizSelection<T> {
  const { random = Math.random } = o;
  const ranked = candidates.filter((c) => !c.deleted).sort((a, b) => interest(b) - interest(a) || byFilmRank(a, b));
  const chosen: T[] = [];
  const missing: { player: string; count: number }[] = [];
  for (const player of new Set(roster)) {
    const rounds = new Map<string, T>(); // best first, so the first of a round is its best
    for (const c of ranked) {
      const key = JSON.stringify([c.demo, c.round]);
      if (c.player === player && !rounds.has(key)) rounds.set(key, c);
    }
    const left = [...rounds.values()], best: T[] = [];
    while (left.length && best.length < ROUNDS_PER_PLAYER) {
      const worth = left.map((c) => best.reduce((v, shown) => v - repeats(c, shown), interest(c)));
      const pick = worth.reduce((top, w, i) => (w > worth[top] + 1e-9 ? i : top), 0); // a tie, float noise aside: the first in rank
      best.push(...left.splice(pick, 1));
    }
    chosen.push(...best);
    if (best.length < ROUNDS_PER_PLAYER) missing.push({ player, count: ROUNDS_PER_PLAYER - best.length });
  }
  const picks = shuffle(chosen, random).map((moment, i) => ({ clip: `q${i + 1}`, moment }));
  return { questions: picks.map(({ clip, moment }) => ({ clip, player: moment.player })), picks, missing };
}

/**
 * The rounds of a quiz with these names, and the names its page shows. A player short of rounds stops it,
 * before any clip or page is made (PLAN.md §7). Another rule for a short player goes here, which is why the
 * names pass through: it could leave that player out of the game.
 */
export function quizRounds<T extends QuizCandidate>(names: QuizNames, candidates: T[], o: { random?: () => number } = {}): { names: QuizNames } & Pick<QuizSelection<T>, "questions" | "picks"> {
  const { questions, picks, missing } = selectQuiz([...names.keys()], candidates, o);
  if (missing.length) {
    const who = missing.map(({ player, count }) => `${names.get(player)} lacks ${count}`).join(", ");
    throw new Error(`no quiz written, every player needs ${ROUNDS_PER_PLAYER} rounds with a kill: ${who}`);
  }
  return { names, questions, picks };
}
