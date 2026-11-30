// The fragmovie's music (PLAN.md §6, best of the week): the user's own audio files in music/
// (gitignored, never committed), which track a run uses, and the cached beat analysis next to each
// track (music/<file>.beats.json).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../config.ts";
import { postFfmpeg } from "../post/ffmpeg.ts";
import { analyse, ANALYSIS_VERSION, ENERGY_STEP, envelope, HOP, SR, type Analysis, type Envelope } from "./beats.ts";

export const MUSIC_DIR = path.join(ROOT, "music");
export const AUDIO_EXT = new Set([".mp3", ".m4a", ".aac", ".wav", ".flac", ".ogg", ".opus"]);

/** The audio files in `dir`, by name. */
export function musicFiles(dir = MUSIC_DIR): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && AUDIO_EXT.has(path.extname(d.name).toLowerCase()))
    .map((d) => d.name)
    .sort((x, y) => x.localeCompare(y, "en", { sensitivity: "base" }));
}

/**
 * Which track a run uses: --music (a path, or a file name in music/), else config.json →
 * montage.music when that file is in music/, else the first audio file by name in music/; null
 * when there is none.
 */
export function pickTrack(music: string | undefined, configured: string | null, dir = MUSIC_DIR): string | null {
  if (music) {
    for (const f of [path.resolve(music), path.join(dir, music)]) if (existsSync(f) && statSync(f).isFile()) return f;
    throw new Error(`--music: no such file: ${music} (neither a path nor a file in ${dir})`);
  }
  if (configured && existsSync(path.join(dir, configured))) return path.join(dir, configured);
  const first = musicFiles(dir)[0];
  return first ? path.join(dir, first) : null;
}

/** Decodes a track to mono Float32 PCM at SR (FFmpeg). Throws when it cannot be decoded. */
export function decodeMono(file: string): Float32Array {
  const r = spawnSync(postFfmpeg(), ["-hide_banner", "-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", String(SR), "-f", "f32le", "pipe:1"], { maxBuffer: 1 << 30 });
  const out = r.stdout as Buffer | null;
  if (r.error || r.status !== 0 || !out || out.length < SR * 4) throw new Error(`cannot decode ${path.basename(file)}: ${r.error?.message ?? String(r.stderr).slice(0, 300) ?? "no audio"}`);
  const copy = new Uint8Array(out.length - (out.length % 4));
  copy.set(out.subarray(0, copy.length));
  return new Float32Array(copy.buffer);
}

type Cached = { version: number; bytes: number; mtimeMs: number; prior: number | null; analysis: Analysis; env: { sr: number; hop: number; seconds: number; onset: string; low: string; energy: string } };
const b64 = (a: Float32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
const unb64 = (s: string) => { const b = Buffer.from(s, "base64"); const u = new Uint8Array(b.length); u.set(b); return new Float32Array(u.buffer); };

const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/**
 * A cache file's analysis and envelope when its key matches (file size and mtime, prior,
 * ANALYSIS_VERSION) and its contents are sound: BPM a finite number in 40–240, phase, seconds and
 * the estimate finite, the bar phase 0–3, the envelope at this module's rate and hop with arrays of
 * the length its seconds imply. Anything else (missing, unparseable, stale or invalid) is null: a
 * cache miss, analysed again, never trusted.
 */
export function readCache(cacheFile: string, st: { size: number; mtimeMs: number }, prior: number | null): { analysis: Analysis; env: Envelope } | null {
  let c: Cached;
  try { c = JSON.parse(readFileSync(cacheFile, "utf8")) as Cached; } catch { return null; }
  if (!c || c.version !== ANALYSIS_VERSION || c.bytes !== st.size || !finite(c.mtimeMs) || Math.round(c.mtimeMs) !== Math.round(st.mtimeMs) || c.prior !== prior) return null;
  const a = c.analysis, e = c.env;
  if (!a || !e || a.version !== ANALYSIS_VERSION || !finite(a.bpm) || a.bpm < 40 || a.bpm > 240 || !finite(a.phase) || a.phase < 0 || a.phase >= 60 / a.bpm
    || !Number.isInteger(a.downbeat) || a.downbeat < 0 || a.downbeat > 3 || !finite(a.estimatedBpm) || !finite(a.seconds) || a.seconds <= 0 || a.prior !== prior) return null;
  if (e.sr !== SR || e.hop !== HOP || !finite(e.seconds) || e.seconds !== a.seconds || [e.onset, e.low, e.energy].some((x) => typeof x !== "string")) return null;
  let env: Envelope;
  try { env = { sr: e.sr, hop: e.hop, seconds: e.seconds, onset: unb64(e.onset), low: unb64(e.low), energy: unb64(e.energy) }; } catch { return null; }
  const frames = Math.floor((e.seconds * SR) / HOP);
  if (Math.abs(env.onset.length - frames) > 1 || env.low.length !== env.onset.length || env.energy.length !== Math.ceil(env.onset.length / ENERGY_STEP)) return null;
  if (!env.onset.every(Number.isFinite) || !env.low.every(Number.isFinite) || !env.energy.every(Number.isFinite)) return null;
  return { analysis: a, env };
}

/**
 * The beat analysis of a track and its envelope, from music/<file>.beats.json when readCache
 * accepts it; else decoded and analysed, and (unless `write` is false: a dry run writes nothing)
 * written there, temp then rename.
 */
export function trackAnalysis(file: string, prior: number | null, write = true): { analysis: Analysis; env: Envelope; cached: boolean } {
  const st = statSync(file);
  const cacheFile = `${file}.beats.json`;
  const hit = readCache(cacheFile, st, prior);
  if (hit) return { ...hit, cached: true };
  const env = envelope(decodeMono(file));
  const analysis = analyse(env, prior);
  if (!write) return { analysis, env, cached: false };
  const c: Cached = { version: ANALYSIS_VERSION, bytes: st.size, mtimeMs: st.mtimeMs, prior, analysis, env: { sr: env.sr, hop: env.hop, seconds: env.seconds, onset: b64(env.onset), low: b64(env.low), energy: b64(env.energy) } };
  const tmp = `${cacheFile}.${process.pid}.tmp`;
  try { writeFileSync(tmp, JSON.stringify(c)); renameSync(tmp, cacheFile); } catch { /* a cache that cannot be written costs only time */ } finally { rmSync(tmp, { force: true }); }
  return { analysis, env, cached: false };
}

/** The cache's file contents for an analysis (the tests build valid and broken caches with it). */
export const cacheContents = (st: { size: number; mtimeMs: number }, prior: number | null, analysis: Analysis, env: Envelope): string =>
  JSON.stringify({ version: ANALYSIS_VERSION, bytes: st.size, mtimeMs: st.mtimeMs, prior, analysis, env: { sr: env.sr, hop: env.hop, seconds: env.seconds, onset: b64(env.onset), low: b64(env.low), energy: b64(env.energy) } } satisfies Cached);
