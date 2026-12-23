// pnpm quiz [--players <n>]: write library/quiz/, the guessing game with silent test patterns for clips
// (src/quiz/). One button per roster player (STEAM_ID64 and FILM_STEAM_ID64S) when .env is there, else
// six; --players overrides. Names are placeholders: nothing is looked up, no game is launched.
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { ROOT, loadRoster } from "../config.ts";
import { quizNames, writeQuizPage } from "../quiz/page.ts";
import { makeTestClips } from "../quiz/test-clips.ts";

const DEFAULT_PLAYERS = 6;

try {
  const { values } = parseArgs({ options: { players: { type: "string" } } });
  const count = values.players !== undefined ? Number(values.players)
    : existsSync(path.join(ROOT, ".env")) ? loadRoster().length : DEFAULT_PLAYERS;
  const names = quizNames(count);
  const items = makeTestClips(names);
  const file = writeQuizPage(items, names, { test: true });
  console.log(`ok: ${names.size} player(s), ${items.length} test clips\n${pathToFileURL(file)}`);
} catch (e) {
  console.error(`pnpm quiz: ${(e as Error).message}`.replace(/7656\d{13}/g, "<SteamID64>"));
  process.exit(1);
}
