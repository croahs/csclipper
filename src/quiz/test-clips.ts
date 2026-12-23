// Stand-ins for real rounds and their clips, so the game can be tried without demos or CS2: made-up
// candidates for the picker, and a silent 3 s test pattern per question it asks.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { ff } from "../post/ffmpeg.ts";
import { QUIZ_DIR, writeQuizPage, type QuizNames } from "./page.ts";
import type { Question, QuizCandidate } from "./select.ts";

const TEST_CLIP = /^test-(?:[0-9a-f]{8}-)?q\d+\.webm$/;

/** Three rounds per player, one more than the quiz shows, so the picker has something to leave out. */
export const testCandidates = (names: QuizNames): QuizCandidate[] => [...names.keys()].flatMap((player) => [
  { score: 90, weapon: "rifle" as const, utility: 0, movement: 0, story: 0 },
  { score: 50, weapon: "smg" as const, utility: 0.5, movement: 1, story: 0 },
  { score: 20, weapon: "awp" as const, utility: 1, movement: 0, story: 1 },
].map(({ score, ...content }, i) => ({ player, score, demo: "test", demoOrder: 0, round: i + 1, startTick: i * 1000, content: { map: "test", ...content } })));

/** Encodes one test pattern, `hue` degrees round the colour wheel. */
function testPattern(file: string, hue: number): void {
  const r = ff(["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=24", "-t", "3", "-vf", `hue=h=${hue.toFixed(2)}`,
    "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-an", file]);
  if (r.status !== 0) throw new Error(`ffmpeg could not make ${path.basename(file)}: ${r.stderr.trim().slice(-300)}`);
}

/**
 * Writes a whole test quiz into `dir`: a clip per question, named and coloured by its place in the
 * shuffled list, never by its player, then the page. The clips are made in a temp folder and get names no
 * earlier run used, so an earlier quiz stays whole until the new index.html is renamed over its own: that
 * one rename is the swap. A run killed on the way leaves the old quiz playable, and its temp folder behind.
 */
export function writeTestQuiz(questions: readonly Question[], names: QuizNames, dir = QUIZ_DIR, encode = testPattern): string {
  mkdirSync(dir, { recursive: true });
  const tmp = mkdtempSync(path.join(dir, ".making-"));
  const run = randomUUID().slice(0, 8);
  try {
    const items = questions.map(({ clip: key, player }, i) => {
      const clip = `test-${run}-${key}.webm`;
      encode(path.join(tmp, clip), (i * 360) / questions.length);
      return { clip, player };
    });
    for (const { clip } of items) renameSync(path.join(tmp, clip), path.join(dir, clip));
    return writeQuizPage(items, names, { dir, test: true });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    removeSpareClips(dir);
  }
}

/** Removes the test clips the page in `dir` does not ask for: the earlier quiz's after a swap, this run's after a failure. */
function removeSpareClips(dir: string): void {
  const index = path.join(dir, "index.html");
  const page = existsSync(index) ? readFileSync(index, "utf8") : "";
  for (const f of readdirSync(dir)) if (TEST_CLIP.test(f) && !page.includes(`"${f}"`)) {
    try { rmSync(path.join(dir, f)); } catch { /* open in a browser on Windows: the next run takes it */ }
  }
}
