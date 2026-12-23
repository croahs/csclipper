// pnpm quiz [--players <n>]: write library/quiz/, the guessing game (src/quiz/). The picker chooses among
// made-up rounds, and silent test patterns stand in for the clips. One button per roster player
// (STEAM_ID64 and FILM_STEAM_ID64S) when .env is there, else six; --players overrides. Names are
// placeholders: nothing is looked up, no game is launched.
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { ROOT, loadRoster } from "../config.ts";
import { quizNames, writeQuizPage } from "../quiz/page.ts";
import { quizRounds } from "../quiz/select.ts";
import { makeTestClips, testCandidates } from "../quiz/test-clips.ts";

const DEFAULT_PLAYERS = 6;

try {
  const { values } = parseArgs({ options: { players: { type: "string" } } });
  const count = values.players !== undefined ? Number(values.players)
    : existsSync(path.join(ROOT, ".env")) ? loadRoster().length : DEFAULT_PLAYERS;
  const roster = quizNames(count);
  const { names, questions } = quizRounds(roster, testCandidates(roster));
  const items = makeTestClips(questions);
  const file = writeQuizPage(items, names, { test: true });
  console.log(`ok: ${names.size} player(s), ${items.length} test clips\n${pathToFileURL(file)}`);
} catch (e) {
  console.error(`pnpm quiz: ${(e as Error).message}`.replace(/7656\d{13}/g, "<SteamID64>"));
  process.exit(1);
}
