// Demo sources (PLAN.md §1). A source fetches what is new since its last run
// and writes the files into demos/inbox/ under a temporary name (leading dot,
// or .part), renaming each when complete, so ingest only ever sees finished
// files. Its own progress (e.g. the last share code) lives in
// state/sources/<name>.json. `pnpm grab` runs every source, then ingest;
// `pnpm go` does not fetch. The sources are the watched folders
// (src/ingest/sources/folders.ts, which is how FACEIT demos arrive) and Valve
// matchmaking (a short CS2 launch on the render account per match,
// valve-fetch.ts; src/ingest/sources/valve.ts).
export type SourceContext = {
  inbox: string;
  stateFile: string; // this source's own state, e.g. state/sources/valve.json
  dryRun: boolean; // list what would be fetched, write nothing
  log: (line: string) => void;
};

export type SourceResult = {
  /** Files renamed into the inbox, complete. */
  fetched: string[];
  /** Items left for the next run, with why (download failed, not ready yet). */
  pending: { item: string; reason: string }[];
  /** Set when the source cannot run at all (no API key): a message, not a failure. */
  skipped?: string;
  /** Set when the source runs but cannot fetch for a known, external reason (a launch refused because CS2 or the FACEIT client runs); its pending items are not failures. */
  blocked?: string;
  /** Set when an item actually failed (a bad download, a failed launch): the CLI exits 1; the item is still pending, nothing is skipped. */
  failed?: boolean;
  /** Set when a game launch's cleanup could not be verified (a cs2.exe may be left, .render.lock stays): pnpm grab runs no further source and no ingest, and exits 3. */
  cleanupUnverified?: boolean;
};

export type Source = {
  name: string;
  fetch(ctx: SourceContext): Promise<SourceResult>;
};

/** pnpm grab's arguments: only --dry-run. Anything else is refused before the lock, so a flag
 * from the removed FACEIT fetch (--login, --browser, --last) cannot start a full grab with its
 * fetch launches. */
export function parseGrabArgs(argv: string[]): { dryRun: boolean } {
  const unknown = argv.filter((a) => a !== "--dry-run");
  if (unknown.length) throw new Error(`pnpm grab: unknown argument(s): ${unknown.join(" ")} (only --dry-run is accepted)`);
  return { dryRun: argv.includes("--dry-run") };
}
