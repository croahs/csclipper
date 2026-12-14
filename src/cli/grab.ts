// pnpm grab [--dry-run]   (PLAN.md's "pnpm fetch"; pnpm's own fetch command takes that name):
// "I have played some games". Runs the demo sources, each writing new demos
// into demos/inbox/, then ingests the inbox. Renders nothing; pnpm go does that.
//   folders  copies new demos from watched folders, read-only (default: CS2's
//            game/csgo, where the FACEIT client's "Watch demo" saves them, its
//            replays/, where the Watch tab's downloads land, and ~/Downloads;
//            config.json sources.folders.dirs). FACEIT demos come only this way: the
//            FACEIT fetch was removed 2026-12-14, both its routes being blocked (docs/faceit-api.md)
//   valve    with STEAM_WEB_API_KEY, STEAM_MATCH_AUTH_CODE, STEAM_LAST_SHARE_CODE: the main
//            account's matchmaking share codes after the last one handled (config.json
//            sources.valve.maxMatchesPerRun, default 5), each demo downloaded by CS2 itself in one
//            guarded launch per code on the render account (valve-fetch.ts; blocked while CS2, a render or the FACEIT client runs)
// Then, with FACEIT_API_KEY, the finish times of the player's recent FACEIT matches are recorded
// (state/sources/matches.json; the library's match dates). Downloads nothing.
// Pending items (a demo not ready yet, a launch refused) are listed, not failures.
// Exit codes: 0 ok, 1 an unknown argument, a source, a download or the FACEIT date lookup failed or ingest rejected a file,
// 2 another pnpm grab is running, 3 a fetch launch's cleanup was not verified (no further source or
// ingest ran; check for cs2.exe by hand).
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { parseEnv } from "node:util";
import path from "node:path";
import { ROOT, Refusal, STATE_DIR, loadIdentities } from "../config.ts";
import { INBOX, ingest, readRegistry } from "../ingest/index.ts";
import { parseGrabArgs, type Source } from "../ingest/sources.ts";
import { NO_KEY, recordMatchDates } from "../ingest/faceit.ts";
import { foldersSource } from "../ingest/sources/folders.ts";
import { MATCHES } from "../library/match-date.ts";
import { RenderLock } from "../render/controller/guards.ts";
import { cleanupUnverified, exitOnSignal } from "../render/controller/launch.ts";
import { NO_KEYS, valveSource } from "../ingest/sources/valve.ts";
import { fetchLauncher } from "../ingest/sources/valve-fetch.ts";
import { quickEditOff } from "../quickedit.ts";

const readEnv = () => (existsSync(path.join(ROOT, ".env")) ? parseEnv(readFileSync(path.join(ROOT, ".env"), "utf8")) : {});

function sources(): Source[] {
  const env = readEnv();
  const conf = JSON.parse(readFileSync(path.join(ROOT, "config.json"), "utf8")).sources ?? {};
  // Watched folders: the configured list, else CS2's game/csgo (from CS2_EXE), its replays/ (the Watch tab's downloads) and ~/Downloads.
  const cs2Exe = env.CS2_EXE?.trim();
  const csgo = cs2Exe ? path.resolve(path.dirname(cs2Exe), "..", "..", "csgo") : undefined;
  const defaults = [...(csgo ? [csgo, path.join(csgo, "replays")] : []), path.join(homedir(), "Downloads")];
  const dirs: string[] = Array.isArray(conf.folders?.dirs) ? conf.folders.dirs.map((d: string) => d.replace(/^~(?=$|[\\/])/, homedir())) : defaults;
  const out: Source[] = [foldersSource({ dirs, knownHashes: () => new Set(Object.keys(readRegistry())) })];
  const valveKey = env.STEAM_WEB_API_KEY?.trim();
  const authCode = env.STEAM_MATCH_AUTH_CODE?.trim();
  if (valveKey && authCode) {
    const ids = loadIdentities();
    const stored = Object.values(readRegistry()).map((d) => d.originalName);
    // A match's padded outcome id leads a stored demo's name: match730_<id>_<n>_<n>.dem from the Watch
    // tab and the fetch launch, valve-<id>_<n>.dem.bz2 from the old GC path. Compared as strings.
    const storedOutcomes = new Set(stored.flatMap((n) => { const m = /^(?:match730_|valve-)(\d{21})_/.exec(n); return m ? [m[1]] : []; }));
    const haveDemo = (padded: string) => storedOutcomes.has(padded);
    out.push(valveSource({ apiKey: valveKey, authCode, startShareCode: env.STEAM_LAST_SHARE_CODE?.trim() || undefined, steamId64: ids.pov, maxMatchesPerRun: conf.valve?.maxMatchesPerRun ?? 5, fetcher: fetchLauncher(ids), haveDemo }));
  } else console.log(`valve: skipped. ${NO_KEYS}`);
  return out;
}

async function main(): Promise<number> {
  let dryRun: boolean;
  try { ({ dryRun } = parseGrabArgs(process.argv.slice(2))); } catch (e) { console.error((e as Error).message); return 1; }
  quickEditOff();
  // One grab at a time: sources advance their state across a whole run.
  // A lock left by a grab that was killed (its pid is gone) is taken over; it guards no game process.
  const lock = new RenderLock(path.join(STATE_DIR, ".grab.lock"));
  const stale = lock.acquire({ takeOverDead: true });
  if (stale !== undefined) console.log(`removed a stale .grab.lock from pid ${stale}, which is no longer running`);
  // Only .grab.lock is released here, on exit. A signal outside a fetch launch ends the process so
  // that exit runs (exitOnSignal); mid-launch the launch's own hook runs its cleanup, releases
  // .render.lock once verified (exit 3 and the lock stays otherwise) and then exits.
  const release = () => lock.release();
  const sig = exitOnSignal("pnpm grab");
  process.on("exit", release);
  try {
    let code = 0;
    for (const s of sources()) {
      try {
        const r = await s.fetch({ inbox: INBOX, stateFile: path.join(STATE_DIR, "sources", `${s.name}.json`), dryRun, log: (l) => console.log(l) });
        if (r.skipped) { console.log(`${s.name}: skipped. ${r.skipped}`); continue; }
        console.log(`${s.name}: ${r.fetched.length} demo(s) fetched${dryRun ? " (dry run: nothing written)" : ""}`);
        if (r.blocked) console.log(`${s.name}: ${r.blocked}`);
        for (const p of r.pending) console.log(`${s.name}: pending ${p.item}: ${p.reason}`);
        if (r.failed) code = 1;
      } catch (e) {
        console.error(`${s.name} FAILED: ${(e as Error).message}`);
        code = 1;
      }
      // Sticky: a game may still be running, so nothing else runs (no further source, no ingest).
      if (cleanupUnverified()) {
        console.error(`${s.name}: a fetch launch's cleanup was not verified; nothing else runs. Check for cs2.exe by hand, then delete state/.render.lock`);
        return 3;
      }
    }
    // FACEIT match dates: a lookup only; a failure is reported and the demos are still ingested.
    const faceitKey = readEnv().FACEIT_API_KEY?.trim();
    if (!faceitKey) console.log(`faceit dates: skipped. ${NO_KEY}`);
    else {
      try {
        const n = await recordMatchDates({ apiKey: faceitKey, steamId64: loadIdentities().pov, file: MATCHES, dryRun });
        console.log(`faceit dates: ${n} match date(s) ${dryRun ? "found (dry run: nothing written)" : "recorded"}`);
      } catch (e) {
        console.error(`faceit dates FAILED: ${(e as Error).message}`);
        code = 1;
      }
    }
    if (dryRun) return code;
    const ing = await ingest();
    if (ing.rewritten) console.log(`registry: ${ing.rewritten} demo path(s) rewritten relative to the repo (state/demos.json)`);
    for (const a of ing.added) console.log(`ingested ${a.originalName}`);
    for (const f of ing.fixed) console.log(`first full packet fixed (CS2 crashes on it as recorded): ${f}`);
    for (const d of ing.duplicates) console.log(`already in the store: ${d}`);
    for (const r of ing.rejected) { console.log(`rejected ${r.name}: ${r.reason}`); code = 1; }
    for (const w of ing.waiting) console.log(`still being written, next run: ${w}`);
    console.log("inbox ingested; run pnpm go to rank and render");
    return code;
  } finally {
    sig.off();
    release();
    process.off("exit", release);
  }
}

main().then((c) => { process.exitCode = cleanupUnverified() ? 3 : c; }, (e) => { console.error(String((e as Error).message)); process.exitCode = cleanupUnverified() ? 3 : e instanceof Refusal ? 2 : 1; });
