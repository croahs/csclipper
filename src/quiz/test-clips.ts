// Stand-ins for real rounds and their clips, so the game can be tried without demos or CS2: made-up
// candidates for the picker, and a silent 3 s test pattern per question it asks.
import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { ff } from "../post/ffmpeg.ts";
import { QUIZ_DIR, type QuizItem, type QuizNames } from "./page.ts";
import type { Question, QuizCandidate } from "./select.ts";

const TEST_CLIP = /^test-q\d+\.webm$/;

/** Three good rounds per player, one more than the quiz shows, so the picker has something to leave out. */
export const testCandidates = (names: QuizNames): QuizCandidate[] => [...names.keys()].flatMap((player) =>
  [90, 70, 50].map((score, i) => ({ player, score, demo: "test", demoOrder: 0, round: i + 1, startTick: i * 1000 })));

/**
 * A clip per question, named and coloured by its place in the shuffled list, never by its player. Made in
 * a temp folder and only then swapped for an earlier run's: a failed run changes nothing.
 */
export function makeTestClips(questions: readonly Question[], dir = QUIZ_DIR): QuizItem[] {
  mkdirSync(dir, { recursive: true });
  const tmp = mkdtempSync(path.join(dir, ".making-"));
  try {
    const items = questions.map(({ clip: key, player }, i) => {
      const clip = `test-${key}.webm`;
      const hue = ((i * 360) / questions.length).toFixed(2);
      const r = ff(["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=24", "-t", "3", "-vf", `hue=h=${hue}`,
        "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-an", path.join(tmp, clip)]);
      if (r.status !== 0) throw new Error(`ffmpeg could not make ${clip}: ${r.stderr.trim().slice(-300)}`);
      return { clip, player };
    });
    for (const f of readdirSync(dir)) if (TEST_CLIP.test(f)) rmSync(path.join(dir, f));
    for (const { clip } of items) renameSync(path.join(tmp, clip), path.join(dir, clip));
    return items;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
