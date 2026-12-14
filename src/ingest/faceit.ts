// FACEIT Data API reads (docs/faceit-api.md): match dates for the library (pnpm grab) and the
// roster's match history (pnpm friends). Nothing here downloads a demo: croclipper's own FACEIT
// demo fetch was removed 2026-12-14, since both routes are blocked (no Downloads API scope, a
// bot check in the automated browser); FACEIT demos arrive through the folders source after the
// user's own "Watch demo" click. Every field read is checked, so a changed shape fails with a
// message naming the field.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export const API = "https://open.faceit.com/data/v4";
export const MATCH_ID = /^[A-Za-z0-9-]{1,64}$/; // FACEIT match ids look like 1-<uuid>
export const TERMINAL = new Set(["cancelled", "canceled", "aborted"]); // match states that never produce a demo
export const ROOM_URL = (matchId: string) => `https://www.faceit.com/en/cs2/room/${encodeURIComponent(matchId)}`;
export const NO_KEY = "FACEIT_API_KEY is not set in .env: nothing looked up. With a key, pnpm grab records when your FACEIT matches finished (the library's match dates) and pnpm friends lists the roster's matches.";
const HISTORY_PAGE = 20;
const MAX_HISTORY_PAGES = 10; // how far back (200 matches) one run looks for match dates

/** Network access, injectable so tests run on recorded fixtures. */
export type Transport = { getJson(url: string, key: string): Promise<{ status: number; body: unknown }> };

const TIMEOUT_MS = 30_000;
export const httpTransport: Transport = {
  async getJson(url, key) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { status: r.status, body: r.headers.get("content-type")?.includes("json") ? await r.json() : await r.text() };
  },
};

// --- the response fields this file relies on (docs/faceit-api.md) ----------------------
export const obj = (v: unknown, what: string): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`FACEIT ${what}: expected an object`);
  return v as Record<string, unknown>;
};
export const str = (o: Record<string, unknown>, k: string, what: string): string => {
  if (typeof o[k] !== "string" || !o[k]) throw new Error(`FACEIT ${what}: field "${k}" missing or not a string`);
  return o[k] as string;
};

export function check(status: number, body: unknown, what: string) {
  if (status === 401 || status === 403) throw new Error(`FACEIT ${what}: HTTP ${status} (API key rejected or lacks access)`);
  if (status !== 200) throw new Error(`FACEIT ${what}: HTTP ${status}`);
  return body;
}

/**
 * Records when the player's FACEIT matches finished (unix seconds, by match id) in `file`
 * (state/sources/matches.json); the library and pnpm week date a demo by the match id in its file
 * name with it. History is read newest first, 20 a page, and stops at the first page that adds no
 * new date (a run after a few games costs three calls, the player lookup included), at the end of history, or after 200
 * matches. No checkpoint: nothing here can pin a later run. A dry run looks up but writes nothing.
 * Returns how many dates were new or changed.
 */
export async function recordMatchDates(o: { apiKey: string; steamId64: string; file: string; dryRun: boolean; transport?: Transport }): Promise<number> {
  const t = o.transport ?? httpTransport;
  const pr = await t.getJson(`${API}/players?game=cs2&game_player_id=${encodeURIComponent(o.steamId64)}`, o.apiKey);
  if (pr.status === 404) throw new Error("FACEIT has no CS2 player for STEAM_ID64");
  const playerId = str(obj(check(pr.status, pr.body, "player lookup"), "player lookup"), "player_id", "player lookup");
  const known: Record<string, number> = existsSync(o.file) ? JSON.parse(readFileSync(o.file, "utf8")) : {};
  let changed = 0;
  for (let page = 0; page < MAX_HISTORY_PAGES; page++) {
    const r = await t.getJson(`${API}/players/${encodeURIComponent(playerId)}/history?game=cs2&offset=${page * HISTORY_PAGE}&limit=${HISTORY_PAGE}`, o.apiKey);
    const body = obj(check(r.status, r.body, "match history"), "match history");
    if (!Array.isArray(body.items)) throw new Error('FACEIT match history: field "items" missing or not an array');
    let added = 0;
    for (const x of body.items) {
      const it = obj(x, "match history item");
      const matchId = str(it, "match_id", "match history item");
      if (!MATCH_ID.test(matchId)) throw new Error(`FACEIT match history: match id with an unexpected form: ${JSON.stringify(matchId.slice(0, 80))}`);
      const finishedAt = it.finished_at;
      // No usable time yet (absent, 0, negative): a date already recorded is never overwritten by one.
      if (typeof finishedAt !== "number" || !Number.isFinite(finishedAt) || finishedAt <= 0 || known[matchId] === finishedAt) continue;
      known[matchId] = finishedAt;
      added++;
    }
    changed += added;
    if (!added || body.items.length < HISTORY_PAGE) break; // nothing new on this page, or the end of history
  }
  if (changed && !o.dryRun) {
    mkdirSync(path.dirname(o.file), { recursive: true });
    const tmp = `${o.file}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(known, null, 1) + "\n");
    renameSync(tmp, o.file);
  }
  return changed;
}
