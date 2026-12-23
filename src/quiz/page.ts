// library/quiz/index.html, the guessing game: who is playing in this clip? The template (page.html,
// committed) with its data inlined, as the library pages are, so it works opened from disk. A player is
// an opaque key and a name, never a SteamID; a clip is a file beside the page whose name gives nothing away.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LIBRARY_DIR } from "../config.ts";
import type { FriendPlayer } from "../ingest/friends.ts";

const TEMPLATE = path.join(import.meta.dirname, "page.html");
export const QUIZ_DIR = path.join(LIBRARY_DIR, "quiz");

/** One question: the clip's file name in the quiz folder and the key of the player it shows. */
export type QuizItem = { clip: string; player: string };
/** Player key → the name on the button, in button order. */
export type QuizNames = ReadonlyMap<string, string>;

/**
 * The name map of a roster of `count` players, in roster order (loadRoster: you first). `players` is
 * friendsReport's list for the same roster; a player without a nickname there is "Spiller <position>".
 */
export function quizNames(count: number, players: readonly Pick<FriendPlayer, "nickname">[] = []): Map<string, string> {
  if (!Number.isSafeInteger(count) || count < 1) throw new Error("a quiz needs at least one player");
  return new Map(Array.from({ length: count }, (_, i) => [`p${i + 1}`, players[i]?.nickname?.trim() || `Spiller ${i + 1}`]));
}

/** A shuffled copy (Fisher-Yates). */
export function shuffled<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Writes index.html into `dir`, beside the clips. `test`: the clips are test patterns, and the page says so. */
export function writeQuizPage(items: readonly QuizItem[], names: QuizNames, o: { dir?: string; test?: boolean } = {}): string {
  const dir = o.dir ?? QUIZ_DIR;
  if (!items.length) throw new Error("a quiz needs at least one clip");
  const unnamed = items.findIndex((it) => !names.has(it.player));
  if (unnamed >= 0) throw new Error(`quiz clip ${unnamed + 1}: its player has no name`);
  const data = JSON.stringify({ test: o.test ?? false, names: [...names], items: items.map(({ clip, player }) => ({ clip, player })) });
  if (/7656\d{13}/.test(data)) throw new Error("the quiz data holds a SteamID64; the page takes opaque keys and names only");
  // Every "<" escaped, so no name can end or reinterpret the script element.
  const html = readFileSync(TEMPLATE, "utf8").replace("/*__QUIZ__*/{}", () => data.replaceAll("<", "\\u003c"));
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "index.html");
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, html);
  renameSync(tmp, file);
  return file;
}
