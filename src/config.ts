// Repo paths, render settings (config.json) and identities (.env).
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const STATE_DIR = path.join(ROOT, "state");
export const LIBRARY_DIR = path.join(ROOT, "library");
export const STEAMID64_BASE = 76561197960265728n;

/** Thrown when a safety check says no; nothing has been launched. CLI exit 2. */
export class Refusal extends Error {}

export type RenderSettings = {
  // The output file is always width x height (16:9 by default). "native"
  // captures at that size; "stretched" captures 4:3 at the same height and
  // post scales it to the output ignoring aspect, as a stretched monitor shows it.
  aspect: "native" | "stretched";
  // "full": the in-play HUD with the spectator-only panels blanked; "bare": crosshair and killfeed only.
  hud: "full" | "bare";
  width: number;
  height: number;
  fps: number;
  captureCrf: number; // HLAE's intermediate encode; post re-encodes at crf
  crf: number;
  fadeSeconds: number;
};

/** Which moments the batch renders per demo: every one scoring minScore or more; none → the best one if fallbackBest. */
export type BatchSettings = { minScore: number; fallbackBest: boolean };
export function loadBatch(file = path.join(ROOT, "config.json")): BatchSettings {
  const b = JSON.parse(readFileSync(file, "utf8")).batch as BatchSettings;
  if (typeof b?.minScore !== "number" || typeof b.fallbackBest !== "boolean") throw new Error("config.json batch needs minScore (number) and fallbackBest (true/false)");
  return { minScore: b.minScore, fallbackBest: b.fallbackBest };
}

/** The batch's pick from a demo's ranked specs (best first). */
export function pickMoments<T extends { score: number }>(ranked: T[], b: BatchSettings): T[] {
  const over = ranked.filter((s) => s.score >= b.minScore);
  return over.length || !b.fallbackBest ? over : ranked.slice(0, 1);
}

/**
 * Demos at or after this game build (header patch_version) show the player's own crosshair from
 * the demo; older ones need it exec'd (docs/modules.md, Crosshair). Empty (absent, null or "")
 * means always the demo's crosshair.
 */
export function loadCrosshairCutoff(file = path.join(ROOT, "config.json")): number | undefined {
  const v = JSON.parse(readFileSync(file, "utf8")).crosshairFromDemoSincePatch as unknown;
  if (v === undefined || v === null || v === "") return undefined;
  if (!Number.isSafeInteger(v) || (v as number) < 0) throw new Error("config.json crosshairFromDemoSincePatch must be a build number (integer) or empty");
  return v as number;
}

/**
 * The reels pnpm go makes for every new demo (AGENTS.md, The standing order) and each take's
 * window around the event: seconds before and after the kill.
 */
export type ReelSetting = { enabled: boolean; beforeSeconds: number; afterSeconds: number };
export type ReelSettings = { deaths: ReelSetting; kills: ReelSetting };
export function loadReels(file = path.join(ROOT, "config.json")): ReelSettings {
  const r = JSON.parse(readFileSync(file, "utf8")).reels ?? {};
  const one = (k: "deaths" | "kills"): ReelSetting => {
    const x = r[k] ?? {};
    if (typeof x.enabled !== "boolean" || !(x.beforeSeconds > 0) || !(x.afterSeconds > 0)) throw new Error(`config.json reels.${k} needs enabled (true/false), beforeSeconds and afterSeconds (> 0)`);
    return { enabled: x.enabled, beforeSeconds: x.beforeSeconds, afterSeconds: x.afterSeconds };
  };
  return { deaths: one("deaths"), kills: one("kills") };
}

/**
 * Ingest: whether the file a demo arrived in (an archive, or a duplicate of a stored demo) is kept
 * in demos/ingested/ once the store holds its content. Default false: it is deleted (the store
 * copy is the demo from then on).
 */
export type IngestSettings = { keepOriginals: boolean };
export function loadIngest(file = path.join(ROOT, "config.json")): IngestSettings {
  const i = JSON.parse(readFileSync(file, "utf8")).ingest ?? {};
  if (i.keepOriginals !== undefined && typeof i.keepOriginals !== "boolean") throw new Error("config.json ingest.keepOriginals must be true or false");
  return { keepOriginals: i.keepOriginals === true };
}

/** The final encode: "auto" = NVENC when FFmpeg has it (x264 if that encode fails), or always "x264" / "nvenc" / "x265". */
export type Encoder = "auto" | "x264" | "nvenc" | "x265";
export function loadEncoder(file = path.join(ROOT, "config.json")): Encoder {
  const e = JSON.parse(readFileSync(file, "utf8")).post?.encoder ?? "auto";
  if (!["auto", "x264", "nvenc", "x265"].includes(e)) throw new Error('config.json post.encoder must be "auto", "x264", "nvenc" or "x265"');
  return e;
}

/** pnpm cut's encode (PLAN.md §6): the x264 CRF (default 18). */
export type CutSettings = { crf: number };
export function loadCut(file = path.join(ROOT, "config.json")): CutSettings {
  const v = { crf: 18, ...JSON.parse(readFileSync(file, "utf8")).cut };
  if (typeof v.crf !== "number" || !(v.crf >= 0 && v.crf <= 51)) throw new Error("config.json cut.crf must be a number from 0 to 51");
  return { crf: v.crf };
}

/** pnpm vertical's output (PLAN.md §6): width x height (even, default 1080x1920) and the x264 CRF (default 18). */
export type VerticalSettings = { width: number; height: number; crf: number };
export function loadVertical(file = path.join(ROOT, "config.json")): VerticalSettings {
  const v = { width: 1080, height: 1920, crf: 18, ...JSON.parse(readFileSync(file, "utf8")).vertical };
  for (const k of ["width", "height"] as const) if (!Number.isInteger(v[k]) || v[k] < 2 || v[k] % 2) throw new Error(`config.json vertical.${k} must be an even whole number of pixels`);
  if (typeof v.crf !== "number" || !(v.crf >= 0 && v.crf <= 51)) throw new Error("config.json vertical.crf must be a number from 0 to 51");
  return { width: v.width, height: v.height, crf: v.crf };
}

/** Sound of the final encode (post.audio) and of share copies (share.audio): "raw" as captured, "even" through src/post/audio.ts's chain. */
export type AudioMode = "raw" | "even";
/**
 * config.json → post.audio (default "raw": a library master keeps the capture's sound, since a clip
 * is never re-rendered and its capture is deleted after publish) or share.audio (default "even").
 */
export function loadAudioMode(section: "post" | "share", file = path.join(ROOT, "config.json")): AudioMode {
  const v = JSON.parse(readFileSync(file, "utf8"))[section]?.audio ?? (section === "post" ? "raw" : "even");
  if (v !== "raw" && v !== "even") throw new Error(`config.json ${section}.audio must be "raw" or "even"`);
  return v;
}

/** config.json → audio: the even-sound chain's parameters, a compressor with make-up gain, then a peak limiter (ranges: src/post/audio.ts). */
export type EvenAudio = {
  thresholdDb: number; // compressor threshold, dBFS
  ratio: number;
  attackMs: number;
  releaseMs: number;
  makeupDb: number; // gain after the compressor
  limitDb: number; // limiter ceiling, dBFS sample peak; its margin to 0 dBTP covers the AAC encode's overshoot
};
export function loadEvenAudio(file = path.join(ROOT, "config.json")): EvenAudio {
  const a = JSON.parse(readFileSync(file, "utf8")).audio ?? {};
  const keys = ["thresholdDb", "ratio", "attackMs", "releaseMs", "makeupDb", "limitDb"] as const;
  for (const k of keys) if (typeof a[k] !== "number" || !Number.isFinite(a[k])) throw new Error(`config.json audio.${k} must be a number`);
  return Object.fromEntries(keys.map((k) => [k, a[k]])) as EvenAudio;
}

/** Clip span rules (PLAN.md §4): lead-in before the engagement start, tail after the last kill. */
export type ClipRules = {
  leadInSeconds: number; tailSeconds: number;
  /** The guessing game only (src/quiz/clips.ts), never read from config.json: a long lead-in stops at the freeze end, not the round's start. */
  afterFreeze?: boolean;
};
export function loadClipRules(file = path.join(ROOT, "config.json")): ClipRules {
  const c = JSON.parse(readFileSync(file, "utf8")).clip as ClipRules;
  for (const k of ["leadInSeconds", "tailSeconds"] as const) if (typeof c?.[k] !== "number" || !(c[k] >= 0)) throw new Error(`config.json clip.${k} must be a number >= 0`);
  return { leadInSeconds: c.leadInSeconds, tailSeconds: c.tailSeconds };
}

export function loadSettings(file = path.join(ROOT, "config.json")): RenderSettings {
  const r = JSON.parse(readFileSync(file, "utf8")).render as RenderSettings;
  for (const k of ["width", "height", "fps", "captureCrf", "crf", "fadeSeconds"] as const) {
    if (typeof r?.[k] !== "number" || !(r[k] >= 0)) throw new Error(`config.json render.${k} must be a number >= 0`);
  }
  if (r.width % 2 || r.height % 2) throw new Error("config.json render width/height must be even (yuv420p)");
  if (r.hud !== "full" && r.hud !== "bare") throw new Error('config.json render.hud must be "full" or "bare"');
  if (r.aspect !== "native" && r.aspect !== "stretched") throw new Error('config.json render.aspect must be "native" or "stretched"');
  return r;
}

/** The game window size the capture runs at, derived from the aspect setting. */
export function captureSize(s: RenderSettings): { width: number; height: number } {
  if (s.aspect === "native") return { width: s.width, height: s.height };
  return { width: Math.round((s.height * 4) / 3 / 2) * 2, height: s.height };
}

export type Identities = {
  pov: string; // STEAM_ID64: the player whose clips these are
  renderAccount: string; // RENDER_STEAM_ID64: the only Steam account allowed to render
  hlaeExe: string;
  cs2Exe: string;
};

// The env file is the only source for the safety identities; a shell variable
// that disagrees with it is refused, never silently preferred.
export function loadIdentities(envFile = path.join(ROOT, ".env")): Identities {
  if (!existsSync(envFile)) throw new Refusal(`refusing: env file ${envFile} missing`);
  const fileEnv = parseEnv(readFileSync(envFile, "utf8"));
  const value = (k: string) => {
    const v = fileEnv[k]?.trim();
    if (!v) throw new Refusal(`refusing: ${k} missing in ${envFile}`);
    const inherited = process.env[k]?.trim();
    if (inherited && inherited !== v) throw new Refusal(`refusing: ${k} in the environment differs from ${envFile}`);
    return v;
  };
  const steamId = (k: string) => {
    const v = value(k);
    if (!/^\d{17}$/.test(v) || BigInt(v) <= STEAMID64_BASE) throw new Refusal(`refusing: ${k} is not a SteamID64`);
    return v;
  };
  return { pov: steamId("STEAM_ID64"), renderAccount: steamId("RENDER_STEAM_ID64"), hlaeExe: value("HLAE_EXE"), cs2Exe: value("CS2_EXE") };
}

export const accountId = (steamId64: string) => (BigInt(steamId64) - STEAMID64_BASE).toString();

/**
 * The film roster (pnpm go --film): STEAM_ID64 first, then FILM_STEAM_ID64S from .env (optional,
 * comma- or whitespace-separated), each a SteamID64, deduplicated. The render account in the list is
 * refused (unless it is STEAM_ID64 itself, rendering on the main account). Errors name an entry's position, never its value.
 */
export function loadRoster(envFile = path.join(ROOT, ".env")): string[] {
  const ids = loadIdentities(envFile);
  const raw = parseEnv(readFileSync(envFile, "utf8")).FILM_STEAM_ID64S?.trim() ?? "";
  const inherited = process.env.FILM_STEAM_ID64S?.trim();
  if (inherited && inherited !== raw) throw new Refusal(`refusing: FILM_STEAM_ID64S in the environment differs from ${envFile}`);
  return parseRoster(ids.pov, ids.renderAccount, raw);
}
export function parseRoster(main: string, renderAccount: string, raw: string): string[] {
  const out = [main];
  raw.split(/[\s,]+/).filter(Boolean).forEach((v, i) => {
    if (!/^\d{17}$/.test(v) || BigInt(v) <= STEAMID64_BASE) throw new Refusal(`refusing: FILM_STEAM_ID64S entry ${i + 1} is not a SteamID64`);
    if (v === renderAccount && v !== main) throw new Refusal(`refusing: FILM_STEAM_ID64S entry ${i + 1} is RENDER_STEAM_ID64; the render account is never filmed`);
    if (!out.includes(v)) out.push(v);
  });
  return out;
}

/**
 * A POV's stand-in wherever a SteamID must not go (the library, job files, reports): the first 8 hex
 * of sha256 of the SteamID64. Library entries of a POV other than STEAM_ID64 carry it as player.key.
 */
export const povKey = (steamId64: string) => createHash("sha256").update(steamId64).digest("hex").slice(0, 8);
/** The key a POV's caches, clip ids and entries carry: none for the main POV (STEAM_ID64), so everything made before stays valid. */
export const povKeyFor = (pov: string, mainPov: string) => (pov === mainPov ? undefined : povKey(pov));

/**
 * pnpm film (config.json → film): per roster player, the `top` best highlights (film weights) scoring
 * `minScore` or more (absent: 0) and the
 * `bloopersTop` best bloopers across every registered demo still on disk; the masters' handles on each
 * side (seconds) and their capture CRF (HLAE's x264, instead of render.captureCrf). The bloopers' bar and
 * thresholds (film.bloopers) are read by loadBlooperSettings.
 */
export type FilmSettings = { top: number; minScore: number; bloopersTop: number; masterHandleSeconds: number; masterCaptureCrf: number };
export function loadFilm(file = path.join(ROOT, "config.json")): FilmSettings {
  const f = JSON.parse(readFileSync(file, "utf8")).film ?? {};
  for (const k of ["top", "bloopersTop"] as const) if (!Number.isInteger(f[k]) || f[k] < 0) throw new Error(`config.json film.${k} must be a whole number >= 0`);
  const minScore = f.minScore ?? 0; // a highlight's film score must reach it (absent: no bound)
  if (typeof minScore !== "number" || !(minScore >= 0)) throw new Error("config.json film.minScore must be a number >= 0");
  const handle = f.masterHandleSeconds ?? 2, crf = f.masterCaptureCrf ?? 8;
  if (typeof handle !== "number" || !(handle >= 0 && handle <= 30)) throw new Error("config.json film.masterHandleSeconds must be a number of seconds from 0 to 30");
  if (!Number.isInteger(crf) || crf < 0 || crf > 51) throw new Error("config.json film.masterCaptureCrf must be a whole number from 0 to 51");
  return { top: f.top, minScore, bloopersTop: f.bloopersTop, masterHandleSeconds: handle, masterCaptureCrf: crf };
}

/**
 * pnpm week (PLAN.md §6, best of the week, the fragmovie): how many highlights, the cap on the
 * video's length, the default track (a file name in music/), the music's level and the shot around
 * each kill (seconds before and after it).
 */
export type MontageSettings = { top: number; maxSeconds: number; music: string | null; musicGainDb: number; shot: { preSeconds: number; postSeconds: number } };
export function loadMontage(file = path.join(ROOT, "config.json")): MontageSettings {
  const m = JSON.parse(readFileSync(file, "utf8")).montage ?? {};
  const top = m.top ?? 10, max = m.maxSeconds ?? 60, gain = m.musicGainDb ?? -7, music = m.music ?? "";
  const pre = m.shot?.preSeconds ?? 0.65, post = m.shot?.postSeconds ?? 0.4;
  if (!Number.isInteger(top) || top < 2) throw new Error("config.json montage.top must be a whole number >= 2");
  if (typeof max !== "number" || !(max >= 10)) throw new Error("config.json montage.maxSeconds must be a number of seconds >= 10");
  if (typeof gain !== "number" || gain > 0) throw new Error("config.json montage.musicGainDb must be a number of dB <= 0");
  if (typeof music !== "string" || (music.trim() && music.trim() !== path.basename(music.trim()))) throw new Error("config.json montage.music must be a file name in music/ (or empty)");
  for (const [k, v] of [["preSeconds", pre], ["postSeconds", post]] as const)
    if (typeof v !== "number" || !(v >= 0.1 && v <= 5)) throw new Error(`config.json montage.shot.${k} must be a number of seconds in 0.1–5`);
  return { top, maxSeconds: max, music: music.trim() || null, musicGainDb: gain, shot: { preSeconds: pre, postSeconds: post } };
}
