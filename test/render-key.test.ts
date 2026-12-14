// Render keys: byte-identical for the same inputs (held captures resume by them), and a post
// worker makes them with the versions the capture was keyed with, not a second probe.
// Run: pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { RenderSettings } from "../src/config.ts";
import { clipRenderKey } from "../src/queue/job.ts";
import { reelRenderKey } from "../src/reel/index.ts";
import { keyVersions } from "../src/render/versions.ts";

const settings: RenderSettings = { aspect: "native", hud: "full", width: 1920, height: 1080, fps: 60, captureCrf: 12, crf: 18, fadeSeconds: 0.5 };
const versions = { cs2: "PatchVersion 1.40.9.6 ClientVersion 2000700", hlae: "2.170.0.0", ffmpeg: "ffmpeg 7.1", demoparser2: "0.42.3", node: "v22.12.0" };
const look = "cl_draw_only_deathnotices 0\n";

// The literals are the keys the inline code made before clipRenderKey and reelRenderKey existed (74003f4).
test("render keys: today's keys for fixed inputs, so held captures keep resuming", () => {
  const base = { settings, versions, slot: 3, look, debugCommands: [] };
  assert.equal(clipRenderKey({ ...base, crosshair: "demo", pov: "76561198000000001" }).renderKey, "6d41eee76e33bfc3");
  assert.equal(clipRenderKey({ ...base, crosshair: "own", pov: "76561198000000002", span: [1000, 2000] }).renderKey, "531d2776ca7571c0");
  const takes = [{ tick: 1000, slot: 2 }, { tick: 5000, slot: 7 }];
  assert.equal(reelRenderKey({ settings, versions, kind: "deaths", takes, look, crosshair: "demo", pov: "76561198000000001" }).renderKey, "192b700f7e7a38e1");
  assert.equal(reelRenderKey({ settings, versions, kind: "kills", takes, look, crosshair: "own", pov: "76561198000000001" }).renderKey, "c19b0466103aee3e");
  // node is recorded beside the key, never part of it.
  assert.equal(clipRenderKey({ ...base, versions: { ...versions, node: "v99" }, crosshair: "demo", pov: "76561198000000001" }).renderKey, "6d41eee76e33bfc3");
  // The parser is a tool version like CS2 and HLAE: a parser bump changes every key once (docs/spikes.md, Retired).
  assert.notEqual(clipRenderKey({ ...base, versions: { ...versions, demoparser2: "0.42.0" }, crosshair: "demo", pov: "76561198000000001" }).renderKey, "6d41eee76e33bfc3");
  assert.notEqual(reelRenderKey({ settings, versions: { ...versions, demoparser2: "0.42.0" }, kind: "deaths", takes, look, crosshair: "demo", pov: "76561198000000001" }).renderKey, "192b700f7e7a38e1");
});

test("render keys: a post worker handed the capture's versions keys as the capture did, after Steam updated CS2", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "croclipper-key-"));
  try {
    // An install laid out as toolVersions reads it: game/bin/win64/cs2.exe beside game/csgo/steam.inf.
    const cs2Exe = path.join(dir, "game", "bin", "win64", "cs2.exe");
    const inf = path.join(dir, "game", "csgo", "steam.inf");
    mkdirSync(path.dirname(cs2Exe), { recursive: true });
    mkdirSync(path.dirname(inf), { recursive: true });
    const ids = { cs2Exe, hlaeExe: path.join(dir, "hlae", "HLAE.exe") };
    const key = (v: typeof versions) => clipRenderKey({ settings, versions: v, slot: 3, look, debugCommands: [], crosshair: "demo", pov: "76561198000000001" }).renderKey;

    writeFileSync(inf, "ClientVersion=2000700\nPatchVersion=1.40.9.6\n");
    const captured = keyVersions(ids); // pnpm go's probe, before the launch
    assert.match(captured.cs2, /PatchVersion 1\.40\.9\.6/);
    const captureKey = key(captured);

    writeFileSync(inf, "ClientVersion=2000701\nPatchVersion=1.40.9.7\n"); // Steam updated CS2 meanwhile
    assert.notEqual(key(keyVersions(ids)), captureKey, "a fresh probe keys differently: no capture would be found under it");
    assert.equal(key(keyVersions(ids, captured)), captureKey);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
