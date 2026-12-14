// FACEIT Data API reads against recorded fixtures (test/fixtures/faceit, shaped like the
// documented API responses; docs/faceit-api.md): the match dates pnpm grab records for the
// library. No network. Run: pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { recordMatchDates, type Transport } from "../src/ingest/faceit.ts";
import { parseGrabArgs } from "../src/ingest/sources.ts";

const FIX = path.join(import.meta.dirname, "fixtures", "faceit");
const fixture = (n: string) => JSON.parse(readFileSync(path.join(FIX, n), "utf8"));
const STEAM = "76561190000000001"; // fake
const KEY = "test-key";
type Item = { match_id: string; status?: string; finished_at?: number };
const mid = (n: number) => `1-${n.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;

function fakeTransport(opts: { items?: Item[]; status?: number; historyStatus?: number; noPlayer?: boolean } = {}): Transport & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async getJson(url, key) {
      calls.push(url);
      assert.equal(key, KEY);
      if (opts.status) return { status: opts.status, body: { errors: [{ message: "forbidden" }] } };
      const u = new URL(url);
      if (u.pathname === "/data/v4/players") {
        assert.equal(u.searchParams.get("game"), "cs2");
        assert.equal(u.searchParams.get("game_player_id"), STEAM);
        return opts.noPlayer ? { status: 404, body: {} } : { status: 200, body: fixture("player.json") };
      }
      if (u.pathname.endsWith("/history")) {
        if (opts.historyStatus) return { status: opts.historyStatus, body: "upstream error" };
        const offset = Number(u.searchParams.get("offset")), limit = Number(u.searchParams.get("limit"));
        const all = opts.items ?? fixture("history.json").items;
        return { status: 200, body: { ...fixture("history.json"), items: all.slice(offset, offset + limit) } };
      }
      return { status: 404, body: {} };
    },
  };
}
const tmpFile = () => path.join(mkdtempSync(path.join(tmpdir(), "croclip-faceit-")), "sources", "matches.json");
const run = (t: Transport, file: string, dryRun = false) => recordMatchDates({ apiKey: KEY, steamId64: STEAM, file, dryRun, transport: t });

test("match dates: the history's finish times are written by match id", async () => {
  const file = tmpFile();
  assert.equal(await run(fakeTransport(), file), 4);
  const want = Object.fromEntries((fixture("history.json").items as Item[]).map((i) => [i.match_id, i.finished_at]));
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), want);
});

test("match dates: a page with nothing new ends the walk; dates already there are kept", async () => {
  const items = Array.from({ length: 50 }, (_, i) => ({ match_id: mid(50 - i), finished_at: 1_000 + 50 - i }));
  const file = tmpFile();
  const t1 = fakeTransport({ items });
  assert.equal(await run(t1, file), 50); // three pages, the last one short
  assert.equal(t1.calls.filter((c) => c.includes("/history")).length, 3);
  // Two new matches on top: page 1 adds them, page 2 adds nothing and ends the walk.
  const t2 = fakeTransport({ items: [{ match_id: mid(52), finished_at: 2_000 }, { match_id: mid(51), finished_at: 1_999 }, ...items] });
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), "1-other": 5 }));
  assert.equal(await run(t2, file), 2);
  assert.equal(t2.calls.filter((c) => c.includes("/history")).length, 2);
  const dates = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(dates[mid(52)], 2_000);
  assert.equal(dates["1-other"], 5);
  assert.equal(Object.keys(dates).length, 53);
});

test("match dates: an unfinished match has no date yet; a cancelled one keeps the time it has", async () => {
  const file = tmpFile();
  assert.equal(await run(fakeTransport({ items: [{ match_id: mid(3), status: "ongoing" }, { match_id: mid(2), status: "cancelled", finished_at: 20 }, { match_id: mid(1), finished_at: 10 }] }), file), 2);
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { [mid(2)]: 20, [mid(1)]: 10 });
});

test("match dates: a dry run looks up but writes nothing", async () => {
  const file = tmpFile();
  assert.equal(await run(fakeTransport(), file, true), 4);
  assert.equal(existsSync(file), false);
});

test("match dates: a rejected key, an unknown player and a malformed history say so", async () => {
  await assert.rejects(run(fakeTransport({ status: 403 }), tmpFile()), /HTTP 403 \(API key rejected or lacks access\)/);
  await assert.rejects(run(fakeTransport({ noPlayer: true }), tmpFile()), /no CS2 player for STEAM_ID64/);
  await assert.rejects(run(fakeTransport({ items: [{ match_id: "bad id!" }] }), tmpFile()), /match id with an unexpected form/);
});

test("match dates: a finish time of 0 or below is no date, and never replaces one already recorded", async () => {
  const file = tmpFile();
  assert.equal(await run(fakeTransport({ items: [{ match_id: mid(1), finished_at: 10 }] }), file), 1);
  assert.equal(await run(fakeTransport({ items: [{ match_id: mid(2), finished_at: 0 }, { match_id: mid(1), finished_at: 0 }, { match_id: mid(3), finished_at: -5 }, { match_id: mid(1), finished_at: Infinity }] }), file), 0); // JSON.parse("1e400") is Infinity
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { [mid(1)]: 10 });
});

test("match dates: an empty history or a failing history call leaves the recorded dates as they are", async () => {
  const file = tmpFile();
  await run(fakeTransport(), file);
  const before = readFileSync(file, "utf8");
  assert.equal(await run(fakeTransport({ items: [] }), file), 0);
  await assert.rejects(run(fakeTransport({ historyStatus: 500 }), file), /match history: HTTP 500/);
  assert.equal(readFileSync(file, "utf8"), before);
});

test("match dates: one run reads at most 200 matches (10 history pages)", async () => {
  const items = Array.from({ length: 220 }, (_, i) => ({ match_id: mid(220 - i), finished_at: 1_000 + 220 - i }));
  const file = tmpFile();
  const t = fakeTransport({ items });
  assert.equal(await run(t, file), 200);
  assert.equal(t.calls.filter((c) => c.includes("/history")).length, 10);
  assert.equal(Object.keys(JSON.parse(readFileSync(file, "utf8"))).length, 200);
});

test("pnpm grab takes only --dry-run; a removed FACEIT flag is refused, not run as a full grab", () => {
  assert.deepEqual(parseGrabArgs([]), { dryRun: false });
  assert.deepEqual(parseGrabArgs(["--dry-run"]), { dryRun: true });
  for (const a of ["--login", "--browser", "--last"]) assert.throws(() => parseGrabArgs([a]), /unknown argument\(s\): --/);
  assert.throws(() => parseGrabArgs(["foo"]), /unknown argument\(s\): foo/);
  assert.throws(() => parseGrabArgs(["--dry-run", "--last", "3"]), /--last 3 \(only --dry-run is accepted\)/);
});
