// Shared argument parsing for the CLIs that take a number of seconds (pnpm go, clip, deaths/victims).

/** setTimeout's longest delay (2^31-1 ms); a longer one fires at once. */
const MAX_SECONDS = 2_147_483;

/**
 * The value after `name` as seconds; undefined when `name` is absent. A missing value, or one that is
 * not a finite number above 0 and up to MAX_SECONDS, refuses: NaN or Infinity would make the launch's
 * timeout compare never fire, and a bare flag would silently run on the default.
 */
export function secondsFlag(args: string[], name: string): number | undefined {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (v === undefined || v.startsWith("--")) throw new Error(`${name} needs a value: a number of seconds`);
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_SECONDS) throw new Error(`${name} must be a positive number of seconds, at most ${MAX_SECONDS}`);
  return n;
}
