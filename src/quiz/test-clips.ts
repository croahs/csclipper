// Stand-ins for the quiz's gameplay clips, so the game can be tried without CS2: silent 3 s test
// patterns, two per player. A clip's file name and hue follow its place in the shuffled list, never its player.
import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { ff } from "../post/ffmpeg.ts";
import { QUIZ_DIR, shuffled, type QuizItem, type QuizNames } from "./page.ts";

export const CLIPS_PER_PLAYER = 2;
const TEST_CLIP = /^test-\d+\.webm$/;

/** Makes the clips in a temp folder and only then swaps them for an earlier run's: a failed run changes nothing. */
export function makeTestClips(names: QuizNames, dir = QUIZ_DIR): QuizItem[] {
  mkdirSync(dir, { recursive: true });
  const tmp = mkdtempSync(path.join(dir, ".making-"));
  try {
    const players = shuffled([...names.keys()].flatMap((key) => Array<string>(CLIPS_PER_PLAYER).fill(key)));
    const items = players.map((player, i) => {
      const clip = `test-${i + 1}.webm`;
      const hue = ((i * 360) / players.length).toFixed(2);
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
