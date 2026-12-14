# M0 gate results

One section per gate from `PLAN.md` → Milestones → M0. Each records:
pass/fail, date, tool versions (CS2 build, HLAE, demoparser2, FFmpeg,
Node), the exact commands and config that worked, and what did not.

## Demo source on this machine

Five FACEIT demos (`1-<uuid>-1-1.dem`, 228–345 MB, server name
"FACEIT.com register to play here") sit in the CS2 install root:
`C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\`.
How they got there: unknown. `game/csgo/replays/` (where Steam's Watch
tab is expected to save matchmaking demos) does not exist; whether MM
demos were ever downloaded here is unknown.

| File (uuid prefix) | File date | Map | Demo `patch_version` |
|---|---|---|---|
| 8e8743a8 | 2026-10-04 | de_inferno | 14188 |
| 4f41ff3c | 2026-10-01 | de_anubis | 14188 |
| 898d9c8a | 2026-05-23 | de_cache | 14164 |
| e6aac266 | 2026-05-23 | de_anubis | 14164 |
| 0c14eb44 | 2026-05-13 | de_cache | 14160 |

## M0.1 Parser, identity, time

**Pass — 2026-10-14.** Script: `spikes/m0-1-parse.ts`. It exits non-zero
when any check below fails and never prints the SteamID64. Reviewed by
GPT-6.1 Sol (two rounds: first "fail" on a circular tickrate and a
weak join, then "pass after fixes"); all findings are folded in.

Versions: Windows 11 x64, Node 24.21.0, pnpm 12.6.0,
`@laihoe/demoparser2` 0.42.0, TypeScript 7.0.2, tsx 4.23.15.

Commands that ran (SteamID64 from `.env` as `STEAM_ID64`), each exit 0
with "gate checks: all passed":

```
pnpm install
pnpm exec tsx spikes/m0-1-parse.ts "C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\1-0c14eb44-2f46-4523-a286-583a65f3477d-1-1.dem"
pnpm exec tsx spikes/m0-1-parse.ts "C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\1-4f41ff3c-8b12-4d76-a974-1b4ed8cda7f1-1-1.dem"
pnpm exec tsx spikes/m0-1-parse.ts "C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\1-898d9c8a-60de-4735-9d02-5121904ad843-1-1.dem"
pnpm exec tsx spikes/m0-1-parse.ts "C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\1-8e8743a8-4f10-4d4d-ad39-859ccae31fa6-1-1.dem"
pnpm exec tsx spikes/m0-1-parse.ts "C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\1-e6aac266-651c-4aee-a197-04bec8309770-1-1.dem"
```

Per demo:

| Demo | user_id | entity_id | kills joined | ticks with no sample | playback_ticks − playback_frames |
|---|---|---|---|---|---|
| 8e8743a8 | 5 | 791 | 16/16 | 0 | 0 |
| 4f41ff3c | 4 | 361 | 29/29 | 0 | 0 |
| 898d9c8a | 5 | 401 | 21/21 | 6 | 6 |
| e6aac266 | 5 | 220 | 24/24 | 2 | 2 |
| 0c14eb44 | 10 | 390 | 16/16 | 24 | 23 (parser starts at tick 0 here) |

**Node binding on Windows.** `pnpm add @laihoe/demoparser2` pulls the
prebuilt `@laihoe/demoparser2-win32-x64-msvc` (an optionalDependency,
napi-rs). No build step, no Rust toolchain. The package is CommonJS;
the ESM spike loads it with `createRequire`. Every export returns `any`
in `index.d.ts`, so the types below are runtime observations. pnpm 12
blocks esbuild's postinstall (a tsx dependency); it is set to `false`
in `pnpm-workspace.yaml` and tsx runs without it.

**Identity.** Steam IDs come back as strings everywhere the spike
looked (`parsePlayerInfo`, every `parseTicks` row, `attacker_steamid` /
`user_steamid` / `assister_steamid` in events), exact to 17 digits.
`steamid` is the join key. Other identifiers for the same player:

- `user_id` and `entity_id` (numbers, `parseTicks`): one value each for
  the whole demo in all five, different per demo (see table).
- name: `name` in `parsePlayerInfo`/`parseTicks`, `attacker_name` /
  `user_name` in events.
- `player_slot` and `account_id` as tick props: accepted, always null.

CS Demo Manager passes `spec_player <user_id + 1>`; M0.2 confirmed that
value selects this player (slot 6 in 8e8743a8).

**Join.** A kill is a `player_death` with `attacker_steamid` = me and
`user_steamid` a different string. Each must have exactly one
`player_hurt` at the same tick, me → same victim, `health` 0; a
`parseTicks` sample for me at the kill tick with `is_alive` true; a
victim sample one tick before with `health` > 0; and a victim sample at
the kill tick with `health` 0 and `is_alive` false. 106 of 106 kills
across the five demos meet all of it; no teamkills among them (team_num
compared at the kill tick).

**`player_death`** (with `other_extra = ["total_rounds_played"]`):
`assistedflash` boolean, `assister_name` string|null,
`assister_steamid` string|null, `attacker_name` string,
`attacker_steamid` string, `attackerblind` boolean, `attackerinair`
boolean, `distance` number, `dmg_armor` number, `dmg_health` number,
`dominated` number, `event_name` string, `headshot` boolean, `hitgroup`
string, `noreplay` boolean, `noscope` boolean, `penetrated` number,
`revenge` number, `thrusmoke` boolean, `tick` number,
`total_rounds_played` number, `user_name` string, `user_steamid`
string, `weapon` string (no `weapon_` prefix, e.g. `ak47`, `glock`),
`weapon_fauxitemid` string, `weapon_itemid` string,
`weapon_originalowner_xuid` string, `wipe` number.

**`player_hurt`:** `armor` number, `attacker_name` string|null,
`attacker_steamid` string|null, `dmg_armor` number, `dmg_health`
number, `event_name` string, `health` number (after the hit),
`hitgroup` string, `tick` number, `total_rounds_played` number,
`user_name` string, `user_steamid` string, `weapon` string. Rows with a
null attacker (0–10 per demo) all have `weapon` "" (cause not
established). On 104 of the 106 lethal hits `dmg_health` exceeds the
victim's `health` at the previous tick, so `dmg_health` is not capped
at remaining HP; "victim low HP" must come from the victim's `health`,
not from subtracting damage.

**`parseTicks`** with `["health","is_alive","team_num","X","Y","Z","pitch","yaw"]`:
numbers, and `is_alive` boolean, plus `name` string, `steamid` string,
`tick` number in every row.

**Round events.** `listGameEvents` lists neither `round_start` nor
`round_end`, but `parseEvent` returns rows for both: `round_start`
{`round` number, `tick`, `total_rounds_played`},
`round_end` {`reason` string|null, `winner` string|null, `round`
number, `tick`, `total_rounds_played`}. `round_officially_ended` and
`begin_new_match` are listed events. Whether these round rows are
right for warmup and round boundaries is an M2 question.

**Time.** `parseHeader` has no tickrate (map_name, patch_version,
server_name, demo_version_name, …), and demoparser2 0.42.0 computes
`game_time` as `net_tick / 64`, so the parser cannot be the source.
The spike reads the demo's own `CDemoFileInfo` frame (header bytes
8–11 give its offset; field 1 `playback_time` float, field 2
`playback_ticks`, field 3 `playback_frames`): `playback_ticks /
playback_time` = 64.000 in all five, and `playback_ticks` equals the
parser's last tick in all five, so parser ticks and the file's tick
count are the same coordinate. Three demos have ticks where
`parseTicks` returns no row for any player (missing parser samples);
in each, the file's own `playback_frames` is lower than
`playback_ticks` by the same count (by one less in 0c14eb44, where the
parser starts at tick 0). That fits the demo having no frame at those
ticks but does not prove it per tick. Whether `demo_gototick` uses the
same coordinate is M0.2. `demo_listhighlights` was not tried.

## M0.2 Repeatable unattended capture

**Pass — 2026-10-14, with Peder's HUD fallback; one check outstanding:
Peder playing the passing clip with sound** (verified here by frame
sampling, decoding and audio-onset timing only). None of the tested
settings hides the spectator HUD (team cards, observed name) on its
own; whether another setting exists is unknown. So the cfg uses
`cl_draw_only_deathnotices 1`: the frame shows the crosshair and the
killfeed and no other HUD. Peder set this rule in advance, relayed by
the parent session: if nothing hides only the panel,
`cl_draw_only_deathnotices 1` (crosshair plus killfeed, nothing else) is
the accepted fallback. Passing run: `spikes/out/1-8e8743a8-5669-6103-1792005708650`.
Still unverified rather than failed: whether TrueView playback matches
live play, and where the viewmodel comes from. Verified on the final
controller: correct player first-person
throughout, lead-in, first frames, audio in sync, finalized playable
file, no xray, no demo UI, the second interval, restart and repeat,
interrupted job recovered by the queue, the CS2-already-open refusal,
and the tick coordinate across a seek. Scripts: `spikes/m0-2-capture.ts` (one job:
guards, cfg, launch, wait, cleanup, mux, validate), `spikes/m0-2-queue.ts`
(retry around it), `spikes/m0-2-sync.ts` (final clip's audio vs parser
ticks), `spikes/demo-fileinfo.ts` (tickrate from the demo file).
Reviewed by GPT-6.1 Sol in seven rounds (fail ×3 on guard/cleanup
robustness, then "pass after fixes" before the look criteria were added,
then write-up fixes); all findings are folded in except the residual pid
race below, which Sol accepted as an open M1 item for a spike.

Versions: CS2 PatchVersion 1.41.9.0 (ClientVersion 2000930, client
protocol 14190 per the console), HLAE 2.192.8 (AfxHookSource2 0.41.8;
`hlae_2_192_8.zip` from github.com/advancedfx/advancedfx releases,
sha256 `f28a2d7c…69b1` matching GitHub's asset digest), FFmpeg 9.0.1
essentials_build (gyan.dev) at `C:\WINDOWS\system32\ffmpeg.exe`, Node
24.21.0, demoparser2 0.42.0. Demo 8e8743a8 (de_inferno, patch 14188).

### CS Demo Manager source read first

akiver/cs-demo-manager at commit `b45a5f29283590c3fd0fc6526564b49567c0b931`
(2026-10-04). Files read: `src/node/counter-strike/launcher/start-counter-strike-with-hlae.ts`
(HLAE and CS2 launch arguments, kills a running CS2 — we refuse
instead), `src/node/video/generation/create-cs2-video-json-file.ts`
(per-sequence command list), `src/node/counter-strike/json-actions-file/json-actions-file-generator.ts`
(`spec_mode 1` before `spec_player <slot>`, minimum action tick 96),
`src/node/counter-strike/launcher/define-cfg-folder-location.ts`
(`USRLOCALCSGO`), `src/node/database/match/fetch-match-players-slots.ts`
(slot = user id + 1), `cs2-server-plugin/cs2-server-plugin/main.cpp`
(`demo_ui_mode 0` before playback). CS Demo Manager schedules commands
with its own server plugin (a `server.dll` it installs into
`game/csgo/csdm/bin`, patching `gameinfo.gi`); we use HLAE's
`mirv_cmd addAtTick` instead and touch nothing in the game install.
HLAE's scheduler (`AfxHookSource2/main.cpp`, `shared/CommandSystem.cpp`
in advancedfx/advancedfx) reads `IDemoFile::GetDemoTick()`.

### Setup

- HLAE unpacked to `tools\hlae\` (gitignored). `tools\hlae\ffmpeg\ffmpeg.ini`:
  ```
  [Ffmpeg]
  Path=C:\WINDOWS\system32\ffmpeg.exe
  ```
- `.env` (gitignored, required): `STEAM_ID64` (POV player),
  `RENDER_STEAM_ID64` (the alt), `HLAE_EXE=C:\Users\--\croclipper\tools\hlae\HLAE.exe`,
  `CS2_EXE=C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\bin\win64\cs2.exe`.
  The capture script reads these from the file only; a shell variable
  that disagrees with the file is refused.

### Guards (AGENTS.md)

Order: take the lock, check, write the job folder, check again,
launch. Every refusal exits 2; a refusal at the first check writes
nothing, one at the second check leaves the job folder (no launch).

- Lock: `spikes\out\.render.lock` created exclusively (`wx`) with the
  controller's pid. Any existing lock refuses; there is no automatic
  takeover (two controllers could race on a stale one). A lock left by a
  crashed controller is deleted by hand after checking no cs2.exe /
  HLAE.exe is left. Released only by its owner, only after cleanup is
  verified.
- Logged-in Steam account: `reg query HKCU\Software\Valve\Steam\ActiveProcess /v ActiveUser`
  → `REG_DWORD 0x…`, the 32-bit account id (0 = nobody logged in).
  Refuse unless it equals `RENDER_STEAM_ID64 − 76561197960265728`;
  refuse outright if it, or `RENDER_STEAM_ID64`, is the main account.
- `cs2.exe` or `HLAE.exe` in `tasklist` → refuse.
- The CS2 command line must contain `-insecure`. No server is ever
  joined: the only map load is `playdemo`.

Refusals tested, each exit 2 with no output folder and no launch:

| Test | Message |
|---|---|
| shell `STEAM_ID64` differs from `.env` | refusing: STEAM_ID64 in the environment differs from …\.env |
| env file with `RENDER_STEAM_ID64` = main account | refusing: never render on the main account |
| env file with `RENDER_STEAM_ID64` = unrelated id | refusing: logged-in Steam account is not RENDER_STEAM_ID64 |
| an existing lock file | refusing: …\.render.lock exists (pid 99999); if no controller is running and no cs2.exe/HLAE.exe is left, delete it by hand |
| a process named `cs2.exe` running (a renamed `PING.EXE`) | refusing: CS2 is already running — the process was left alone |
| second job while a job's own CS2 ran (earlier controller version) | refusing: CS2 is already running; the running job finished normally |

The main-account refusal was lifted 2026-11-30: naming the main account
in `RENDER_STEAM_ID64` is now the user's own opt-in, which `pnpm check`
warns about (AGENTS.md, Rules).

Not tested against a CS2 Peder started himself (by rule); the check is
by image name, so it does not depend on who started the game.

### Cleanup: only owned processes

The controller owns the HLAE loader it spawned (its spawn pid, image
HLAE.exe, created after the spawn) and every descendant of it, found
from one `Get-CimInstance Win32_Process` snapshot per 0.5 s poll: a
process whose `ParentProcessId` is an owned process that is present in
the same snapshot with the exact identity recorded for it, and whose
creation time is later than its parent's. Identity = pid + creation
time + image name, so a reused pid is never treated as ours. Every
process query has a 15 s timeout. In every final run the owned tree
was `HLAE.exe → cs2.exe → ffmpeg.exe + conhost.exe`, found before HLAE
exited.

Cleanup (job end, timeout, `--kill-after`, a caught or uncaught error,
SIGINT/SIGBREAK/SIGHUP/SIGTERM): loader first, then each owned process
still running, individually `taskkill /PID <pid> /F` after re-checking
its identity; then poll up to 10 s until
no owned process is running **and no cs2.exe at all** is running (none
was at launch). Anything left = "cleanup not verified": exit 3, lock
kept, the queue stops. An uncaught error runs cleanup before choosing
its exit code, and the exit handler sets exit 3 if cleanup fails.
Before anything is launched there is nothing to clean up, so a refusal
stays exit 2.

- Enumeration failure, tested with `--test-snapshot-fail-after 15`
  (every process snapshot throws from 15 s after launch): exit 3,
  "CLEANUP NOT VERIFIED (controller error: test snapshot failure …)",
  lock kept, the job's cs2.exe left running as designed; it was then
  closed by hand (`taskkill /PID <its pid> /F` after checking the pid
  was still that cs2.exe) and the lock deleted. The controller's summary
  line says "CLEANUP NOT VERIFIED" in that case, never "game gone".
- Crash path, tested with `--test-crash-after 20` (uncaught error 20 s
  after launch, during load): "killed cs2.exe pid 20672", exit 1, lock
  released,
  nothing left in `tasklist`.
- Controller hard-killed (`taskkill /PID <node pid> /F`, 15 s after
  launch, during load; previous controller version): `cs2.exe` was gone
  within 3 s too, its `console.log` ending mid-load with no quit line,
  no `result.json`, lock left behind. The likely mechanism is that Node
  (libuv) puts spawned processes in a kill-on-close job object that
  HLAE's `cs2.exe` inherits; that is an inference from one test, not
  verified. Killing the controller during recording, and closing its
  console window, were not tested.

### Launch (what the script runs)

Environment `USRLOCALCSGO=<job>\usrlocal` (CS Demo Manager's
approach): CS2 reads `cfg\croclip_job.cfg` from there and writes its
user config (convars, keys, video) there instead of the normal
location. It still logs "Saved 'cs2_user_convars.vcfg' to
SteamRemoteStorage" on quit, so the convars the cfg sets reach the
alt's Steam Cloud despite `-afxDisableSteamStorage`.

```
tools\hlae\HLAE.exe -noGui -autoStart -noConfig -afxDisableSteamStorage -customLoader
  -hookDllPath C:\Users\--\croclipper\tools\hlae\x64\AfxHookSource2.dll
  -programPath "…\game\bin\win64\cs2.exe"
  -cmdLine "-insecure -novid -sw -width 1280 -height 720 -condebug +exec croclip_job +playdemo \"<demo path>\""
```

HLAE exits after injecting; the job is over when the owned `cs2.exe`
exits. `-condebug` writes `game\csgo\console.log` in the CS2 install
(copied into the job folder).

### Job cfg (interval A, generated)

```
// croclipper M0.2 job 1-8e8743a8-5669-6103
mirv_cmd clear
sv_cheats 1
exec croclip_look
demo_ui_mode 0
spec_show_xray 0
cl_spec_show_bindings 0
cl_show_observer_crosshair 2
cl_drawhud 1
cl_draw_only_deathnotices 1
cl_radar_show_all_players_when_spectating 0
cl_demo_predict 2
cl_showfps 0
fps_max 0
engine_no_focus_sleep 0
volume 0.5
cl_hud_telemetry_frametime_show 0
cl_hud_telemetry_net_misdelivery_show 0
cl_hud_telemetry_ping_show 0
cl_hud_telemetry_serverrecvmargin_graph_show 0
cl_trueview_show_status 0
r_show_build_info 0
help spec_show_xray
help cl_spec_show_bindings
help cl_show_observer_crosshair
help cl_drawhud
help cl_draw_only_deathnotices
help cl_demo_predict
help cl_radar_show_all_players_when_spectating
help engine_no_focus_sleep
help fps_max
help demo_ui_mode
mirv_streams record name "<job folder>/hlae"
mirv_streams record startMovieWav 1
mirv_streams settings add ffmpeg croclip "-c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p {QUOTE}<job folder>/hlae/video.mp4{QUOTE}"
mirv_streams record screen settings croclip
mirv_streams record screen enabled 1
mirv_streams record fps 60
mirv_cmd addAtTick 96 demo_gototick 5541
mirv_cmd addAtTick 5557 spec_mode 1
mirv_cmd addAtTick 5558 spec_player 6
mirv_cmd addAtTick 5669 mirv_streams record start
mirv_cmd addAtTick 6103 mirv_streams record end
mirv_cmd addAtTick 6167 quit
mirv_cmd print
```

What came out of this:

- **No demo UI:** `demo_ui_mode 0` in the cfg body, i.e. before
  playback starts. Scheduled from `mirv_cmd` after the seek it does
  nothing and the playback panel and "[MOUSE]: Next Player / [SPACE]:
  Next Camera" hints are captured. With it in the cfg, the frames show
  no playback panel, no spectator hints and no console; radar,
  scoreboard strip, killfeed, health, money and ammo stay.
- `mirv_cmd addAtTick <tick> <cmd…>` joins its arguments with spaces
  and the console strips quotes, so only quote-free commands are
  scheduled; anything with a path goes in the cfg body.
- HLAE fires every scheduled command whose tick lies in (previous
  frame's tick, this frame's tick] (`CommandSystem::OnExecuteCommands`),
  so a forward `demo_gototick` fires everything scheduled inside the
  jumped range at once. Nothing is scheduled between the seek command
  (tick 96) and the seek target.
- `spec_mode 1` / `spec_player <user_id + 1>` run 16–17 ticks after the
  seek target, never on the seek tick (CS Demo Manager #1238).
- `echo` from a scheduled command does not appear in `console.log`.
- Finalize: probe raw `video.mp4` and `audio.wav` (stream present,
  duration within 3 frames of the interval), decode raw video with
  `ffmpeg -v error -xerror -f null` (exit 0, no stderr), mux
  `ffmpeg -i video.mp4 -i audio.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest clip.tmp.mp4`,
  probe and decode that the same way, then rename to `clip.mp4`. One
  fresh output folder per attempt (an existing one is refused) and
  exactly one `take*` folder in it.

### Looks like real gameplay (PLAN.md render settings)

Added after the runs below, in four launches on the final controller
(the capture path is unchanged; only cfg lines were added), plus one
discovery launch and one more render.

- **Player's own look, read only.** `croclip_look.cfg` is generated per
  job from the main account's
  `C:\Program Files (x86)\Steam\userdata\<main account id>\730\local\cfg\cs2_user_convars_0_slot0.vcfg`
  (crosshair, viewmodel) and `…\local\cfg\cs2_machine_convars.vcfg` (HUD
  colour, radar, safezone, `viewmodel_presetpos`); `…\730\remote\cs2_user_convars.vcfg`
  holds the same convars on this machine (both dated 2026-10-11). Only
  look convars are copied (`cl_crosshair*`, `crosshair`,
  `cl_grenadecrosshair*`, `cl_ironsight_*`, `viewmodel_*`, `cl_hud_color`,
  `cl_hud_radar_*`, `cl_radar_*`, `safezonex/y`, `cl_teamid_overhead*`,
  `hud_showtargetid`, `cl_showloadout`, `cl_prefer_lefthanded`,
  `cl_show_clan_in_death_notice`); split-screen variants (`name$N`, e.g.
  `hud_scaling$3`, `cl_teamid_overhead_mode$2`) are skipped. Nothing is
  written to either account's userdata. The job cfg execs it first,
  then the fixed settings, so those win.
- **Convar names** checked against `client.dll` / `engine2.dll` strings:
  all present as exact names except `spec_show_lineup`, which does not
  exist in this build. The spectator-hints convar is
  `cl_spec_show_bindings` ("Toggle the visibility of the spectator
  bindings."); an earlier cfg used `spec_show_bindings`, which is not a
  convar. In the runs tested, console command output did not reach
  `console.log` under `-condebug`: `echo`, `help`, `find` and `cvarlist` were run from
  `mirv_cmd` after load in a discovery launch (`--discover`, job
  `1-8e8743a8-5669-6103-1792005255770`, no recording) and only HLAE's
  own listing appeared. So a missing "Unknown command" line proves
  nothing; names were checked against the binaries instead.
- **No xray:** `spec_show_xray 0`. Frame at 3.0 s of
  `1-8e8743a8-5669-6103-1792004525217`: no outlines or name/health labels
  through walls (the earlier `1792000445442` had them).
- **HUD (runs before the fallback):** `cl_drawhud 1`,
`cl_spec_show_bindings 0`, `cl_radar_show_all_players_when_spectating 0`,
  `cl_showfps 0`, telemetry off, `r_show_build_info 0`. The frames show
  the full HUD in Peder's safezone and radar layout, no demo UI.
- **Spectator HUD — no clean hide; fallback chosen.** The top bar shows all ten player cards with
  name, health and money, and the bottom panel shows the observed
  player's name ("croa") next to health. Live play shows neither.
  Tried `cl_spec_stats 0` (job `1792005302266`, frame at 3.0 s): no
  change; then the sweep below. `cl_force_spec_hud_color_to_team`
  (colour only) was tried in the sweep below. No tested convar switches the HUD from
  the spectator layout to the player layout.

  Candidate sweeps, one recording each (`--candidates`): each candidate
  is set at the start of its own 128-tick (2 s) window and reset at its
  end; the tick table is in each job's `job.json`. The full list ran in
  job `1-8e8743a8-5669-6693-1792005976349` (ticks 5669–6693; baseline
  forced to `cl_draw_only_deathnotices 0`, `cl_spec_show_bindings 1`,
  `cl_spec_stats 1` at record start). Frames read at mid-window:

  | Window (video s) | Candidate | Team cards (top) | Name next to health | Also removed |
  |---|---|---|---|---|
  | 0 (0–2) | baseline | shown | shown | — |
  | 1 (2–4) | `cl_draw_only_deathnotices 1` | gone | gone | radar, health, armor, money, ammo, weapon list; crosshair and killfeed stay |
  | 2 (4–6) | `cl_teamcounter_playercount_instead_of_avatars 1` | replaced by "3 ALIVE · timer · 5 ALIVE" with the score | shown | nothing else |
  | 3 (6–8) | `cl_hide_avatar_images 1` | shown | shown | nothing visible |
  | 4 (8–10) | `cl_spec_show_bindings 0` + `cl_spec_stats 0` | shown | shown | nothing visible |
  | 5 (10–12) | `cl_force_spec_hud_color_to_team 1` | shown | shown | nothing visible |
  | 6 (12–14) | `cl_drawhud_force_teamid_overhead -1` | shown | shown | nothing visible |
  | 7 (14–16) | baseline | shown | shown | — |

  An earlier sweep (`1-8e8743a8-5669-6565-1792005609335`, on the cfg
  before the fallback) agrees for the candidates it shared, plus
  `cl_spec_stats 1` alone (no change).
  `cl_hud_playercount_showcount` and `cl_hud_playercount_pos` do not
  exist in this build. Strings in `client.dll` containing
  `teamcounter`, `spectator_hud` or `spec_hud` that are convars:
  `cl_teamcounter_playercount_instead_of_avatars` and
  `cl_force_spec_hud_color_to_team`, both tested. The `find`/`cvarlist`
  dumps produced no output in `console.log`. No tested candidate removed
  the cards and the name without the rest of the HUD, so Peder's
  fallback applies: `cl_draw_only_deathnotices 1`.
  `cl_teamcounter_playercount_instead_of_avatars 1` is the alternative if
  the full HUD with a compact top bar (and the name) is preferred.

  Passing run `1792005708650` (interval A, final cfg): 408 frames, ok,
  cleanup verified, TrueView active for croa; sampled every 0.5 s: the
  X crosshair at screen centre in every sample, killfeed with croa's
  kills from 4.4 s, no team cards, no name, no other HUD, no demo UI.
  Audio track present; isolated shots at −50 and −54 ms against the
  parser ticks (video side not measurable: the ammo counter is hidden).
  Repeat, interrupt and tick evidence come from the earlier runs with
  the full HUD; only this one run uses the fallback cfg.
- **Frame pacing:** `fps_max 0`, `engine_no_focus_sleep 0`, HLAE
  `mirv_streams record fps 60`.
- **TrueView:** with `cl_demo_predict 1` the console says "Demo is
  version 14188, client is version 14190. TrueView is DISABLED as per
  cl_demo_predict=1" (and the same for the May demo, 14160). With
  `cl_demo_predict 2`: "TrueView is ENABLED as per cl_demo_predict=2"
  and "Added TrueView prediction for player slot 5 (croa)" on the
  October demo; slot 10 (croa) on the May demo. The cfg uses 2. Run
  `1792005302266` logs "TrueView active for slot 5" (croa) plus 532
  lines of "TrueView can't determine last executed command number on
  server from command lookahead"; what that costs visually is unknown.
  What visibly changes with TrueView, and whether recoil, viewmodel
  kick and aim punch look like live play: **unknown** (no side-by-side
  with live footage was made; Valve's note that recoil, muzzle flash,
  blood and ragdolls land one or two frames late in playback is not
  checked here).
- **Crosshair — passes, from the demo.** The game's own description:
  "cl_show_observer_crosshair: Show the crosshair of the player being
  observed. 0 = off, 1 = friends and party only, 2 = everyone". Runs
  with 1 (`1792004525217`), 2 (`1792004711895`) and 0 (`1792004771260`)
  all show the same small white X-shaped crosshair, also present in
  clips without the main account's crosshair convars. Peder confirmed
  (via the parent session) that this X is his crosshair, so the
  crosshair in frame passes. Where it comes from is unknown: it does
  not follow the vcfg crosshair convars or the observer-crosshair value
  (0, "off", still drew it); plausibly the demo carries it. The cfg uses
  2 (everyone); whether that holds for other demos is unknown.
- **Viewmodel:** looks identical with and without the main account's
  `viewmodel_*` convars (frame 120 of A); plausibly the demo's own
  player viewmodel is drawn, i.e. Peder's at match time. Not proven.

### Launch count

64 job folders in `spikes/out/` hold a config CS2 wrote at launch, i.e.
64 CS2 launches by this session's controller up to and including job
`1792005976349`, the last launch for M0 (10 more folders are dry runs and refusals that never
launched). The parent session counted 66 windows; the difference is
unexplained. This log documents the runs that carry evidence; the rest
were earlier controller and cfg versions.

### Runs (final controller)

Interval A = ticks 5669–6103 (pistol-round 2k, 6.78 s), B =
52698–54302 (round-8 3k, 25.06 s). Every run is a fresh CS2 launch
after the previous one exited; A ran twice in a row this way (restart
and repeat). Folders under `spikes/out/` (gitignored). All runs:
`cleanup_verified: true`, lock released, no cs2.exe / HLAE.exe /
ffmpeg.exe left.

| Run | Folder suffix | Wall | Frames (expected) | Result |
|---|---|---|---|---|
| A | 5669-6103-1792003507171 | 32 s | 408 (406.9) | ok, 6.79 s |
| B, second interval | 52698-54302-1792003544263 | 46 s | 1503 (1503.75) | ok, 25.04 s |
| A, repeat | 5669-6103-1792003596729 | 32 s | 408 | ok, 6.79 s |
| queue: B interrupted (`--kill-after 2`) | 52698-54302-1792003633709-a1 | — | — | failed as intended: owned cs2.exe and ffmpeg.exe killed, raw `video.mp4` 11.5 MB with no moov atom (unreadable), no `clip.mp4` |
| queue: B retry, fresh launch | 52698-54302-1792003665741-a2 | — | — | ok, 25.04 s; queue exit 0 |
| crash test (`--test-crash-after 20`) | 52698-54302 (no result.json by design) | — | — | exit 1, owned cs2 killed, lock released |

Commands (demo = the 8e8743a8 path from M0.1):

```
pnpm exec tsx spikes/m0-2-capture.ts "<demo>" 5669 6103 --timeout 240
pnpm exec tsx spikes/m0-2-capture.ts "<demo>" 52698 54302 --timeout 300
pnpm exec tsx spikes/m0-2-queue.ts "<demo>" 52698-54302 --interrupt-first 2
pnpm exec tsx spikes/m0-2-capture.ts "<demo>" 52698 54302 --timeout 300 --test-crash-after 20
pnpm exec tsx spikes/m0-2-sync.ts spikes/out/<folder>
```

Checked on the final clips (A 1792003507171 and 1792003596729, B
1792003544263), frames sampled every 0.5 s across the whole clip (14 per
A, 50 for B): the first frame is the game, not a loading screen;
first-person on the POV player in every sample (the player's own
viewmodel; the spectator HUD shows the player's name next to health;
the killfeed shows the player's kills); 3 s (A) and 2 s (B) of lead-in
before the first kill; no demo UI. The one odd frame in A (white box
mid-screen at 2.0 s) is the in-game "MATCH START" banner animating in.
All have an AAC track and decode clean. Not played back in a player
with sound yet (frame sampling and decode checks only).

### Tick coordinate and A/V sync

- Parser → `demo_gototick`: the seek to the parser tick lands exactly
  there in every run ("Demo Skipping finished at tick 5541 / 52570 /
  87441").
- Parser → HLAE scheduling → final clip, measured on shots: the HUD ammo
  count (video) and the gunshot onset in the clip's AAC track (audio,
  `m0-2-sync.ts`), at a shot near the start and one near the end of each
  interval, in seconds after the record-start tick:

  | Run | Shot (parser) | Video | Audio |
  |---|---|---|---|
  | A 1792003507171 | 3.000 / 3.969 | 3.000 / 3.967 | 3.000 / 3.960 |
  | A 1792003596729 | 3.000 / 3.969 | 3.000 / 3.967 | 3.000 / 3.960 |
  | B 1792003544263 | 9.781 / 22.563 | 9.750 / 22.533 | 9.740 / 22.525 |

- So parser ticks, `demo_gototick` and HLAE's tick scheduling use the
  same coordinate, including after a long seek (96 → 52570). Video and
  audio in the final file agree within 10 ms at both ends of both
  intervals. Each launch's clip sits 0–2 frames (0–36 ms) early against
  the parser ticks across the runs measured on video; the fallback run
  shows −50/−54 ms on audio, the same at start and end, varying between launches;
  frame counts for the same interval vary by ±2. The cause is not
  established. PLAN.md's per-job output-time ↔ tick mapping therefore
  has to be measured per job rather than assumed (an M1 decision).
- `m0-2-sync.ts` matches each shot to the nearest onset; only isolated
  shots (>300 ms after the previous one) are meaningful, since sprays
  mask onsets, and a few isolated shots still match another player's
  sound (offsets of 100–900 ms in its output).

Earlier runs on previous controller versions (image-name kills; the
demo panel visible while `demo_ui_mode 0` was scheduled; per-process
polling slow enough that a "4 s" interrupt landed after recording
ended; ownership by parent pid without the same-snapshot check) are in
`spikes/out/` too; they are superseded.

### Not done / open

- **Stray input moves the camera.** A click on the CS2 window during a
  render switches the spectated player (MOUSE1 = next player in
  spectator mode); it happened in an M0.3 run when Peder clicked the
  window. Emulated with `--test-spec-next` (schedules `spec_next` at
  +3 s and +6 s): neither `spec_lock_to_accountid <account id>` nor
  `spec_lock_to_current_player 1` after `spec_player` stops it, so both
  were dropped again (`spec_autodirector 0` was tried alongside and is
  not needed). Options for M1: unbind mouse/keys in the render-only
  user config (`USRLOCALCSGO`; it syncs to the alt's Steam Cloud),
  re-issue `spec_player` every few ticks, or detect it in validation.
  Until then: hands off the game window while it renders.
- Residual race: a pid recycled between the identity re-check and
  `taskkill /PID` (milliseconds apart) would be killed; descendants
  that live shorter than one 0.5 s poll are never seen. Closing this
  needs handle-based termination or a Windows Job Object, which is M1
  controller work.
- Controller killed during recording, or its console closed: untested.
- The 0–2 frame per-launch offset is measured, not explained.
- `-condebug` writes into the CS2 install folder; `con_logfile` to a
  job path was not tried.
- Resolution (1280×720), 60 fps and x264 crf 18 are spike values, not
  decisions.

## M0.3 Old demo (gate dropped)

Peder dropped this gate from PLAN.md on 2026-10-14, after these runs;
no verdict. The evidence stays as a data point: one five-month-old
demo went through the M0.2 path. Its full-cfg run
`1-0c14eb44-87569-88322-1792004563487` shows the same X crosshair (later
confirmed as Peder's) and the same spectator HUD as M0.2. The old demo itself plays, seeks and records like the
current one, and TrueView stays available: `cl_demo_predict 1` →
"TrueView is DISABLED", `cl_demo_predict 2` → "Demo is version 14160,
client is version 14190. TrueView is ENABLED as per cl_demo_predict=2"
and "Added TrueView prediction for player slot 10 (croa)". No xray, no
demo UI in that run.

Demo 0c14eb44 (de_cache, FACEIT, file date
2026-05-13, five months old; demo `patch_version` 14160). The
measurements below are from run `1792003744767`: the final M0.2
controller, before the look settings were added (`cl_demo_predict`
unset, i.e. 1; no look cfg). The full-cfg run is `1792004563487` (above).

```
pnpm exec tsx spikes/m0-2-capture.ts "C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\1-0c14eb44-2f46-4523-a286-583a65f3477d-1-1.dem" 87569 88322 --timeout 300
pnpm exec tsx spikes/m0-2-sync.ts spikes/out/1-0c14eb44-87569-88322-1792003744767
```

Interval: round 12 Glock 4k (kills at ticks 87761–88162), 87569–88322,
11.77 s. POV `spec_player 11` (user_id 10 + 1).

- CS2 loads it: console "Demo is version 14160, client is version
  14190. TrueView is DISABLED as per cl_demo_predict=1" — a warning, no
  failure. The map loaded from the current install.
- Seek: "Demo Skipping finished at tick 87441" = the scheduled seek
  target. Record: 705 frames @ 60 against 706 expected.
- `result.json`: ok, `cleanup_verified` true (owned tree HLAE → cs2 →
  ffmpeg + conhost), `clip.mp4` 11.75 s, video and audio streams,
  decodes clean. Wall time 38 s; no cs2.exe/HLAE.exe/ffmpeg.exe left afterwards.
- Audio (final clip) vs parser shots: isolated-shot offsets −53, −33,
  −31, −24, +12 ms (one more matched another sound at +402 ms).
- Frames sampled every 0.5 s across the clip: first-person on the POV
  player throughout (Glock, then knife),
  the 4k in the killfeed and the round-win banner at the end, no
  demo playback panel or spectator hints.

An earlier run of this interval (1792001366897, previous controller
version) is void: Peder clicked
the CS2 window during it, and the camera left the POV player (see M0.2,
stray input).

Covers one old demo, as the gate asks. The other two May demos (patch
14164) were not rendered. Demos older than five months, or from before
a map change, are untested.

## M1 add-on: spectator HUD via `mirv_panorama` (2026-10-14)

Goal: the full in-play HUD with only the spectator-only elements blanked
(the ten player cards; the observed player's name next to health). Two
launches, the add-on's whole budget; the default clip look is unchanged
(`cl_draw_only_deathnotices 1`). Script: `spikes/m0-2-capture.ts
--panorama` (cfg body `cl_draw_only_deathnotices 0`, cumulative 2 s
windows, tick table in `job.json`, frames read mid-window). Same versions
as M0.2; interval A extended to fill the windows.

```
pnpm exec tsx spikes/m0-2-capture.ts "<demo>" 5669 6181 --panorama --timeout 240   # run 1
pnpm exec tsx spikes/m0-2-capture.ts "<demo>" 5669 6309 --panorama --timeout 240   # run 2
```

HLAE output (`mirv_panorama` errors, `__mirv_panorama_print_children`)
lands in `console.log` under `-condebug`. The dump without an argument
lists the `Hud` root's direct children; with a panel id
(`__mirv_panorama_print_children HudTeamCounter`) it lists that panel's
children. Panel ids and classes came from the game's hud CSS in the VPKs
(teamcounter, healthammocenter).

Run 1 (`1-8e8743a8-5669-6181-1792008667208`):

| Window (video s) | Command (scheduled, cumulative) | Result |
|---|---|---|
| 0 (0–2) | baseline, full HUD | cards, timer, score, radar, money, health, name, ammo, weapons |
| 1 (2–4) | `mirv_panorama panelStyle panelId=HudSpecplayerRoot opacity=0` | "Could not find panel HudSpecplayerRoot"; no change (it is a CSS class) |
| 2 (4–6) | `mirv_panorama panelStyle panelId=HudTeamCounter opacity=0` | whole top bar gone: cards, round timer and score; everything else stays |
| 3 (6–8) | both `opacity=1` | top bar back |

Run 2 (`1-8e8743a8-5669-6309-1792009023984`):

| Window (video s) | Command (scheduled, cumulative) | Result |
|---|---|---|
| 0 (0–2) | baseline, full HUD | as above |
| 1 (2–4) | `mirv_panorama panelStyle panelClassName=HudSpecplayer__player-name-contianer opacity=0` | "Could not find panels with className …"; name stays |
| 2 (4–6) | `mirv_panorama panelStyle panelClassName=HudSpecplayer__Avatar opacity=0` | same error; no change |
| 3 (6–8) | `mirv_panorama panelStyle panelId=TeamLargeCT opacity=0` and `… panelId=TeamLargeT opacity=0` | **the ten cards gone; round timer and score stay**; nothing else lost |
| 4 (8–10) | all four `opacity=1` | cards back |

Dumps in run 2: `HudTeamCounter` → `TeamCounterBG`; `HudBottomCenter` →
(null), `HudVanityLoadout`, (null).

Result: the cards have a clean hide (`TeamLargeCT` + `TeamLargeT`,
scheduled after `spec_player`). The name next to health does not: the
class names from the CSS are not found by `panelClassName` and the panel
holding the health/name bar is not identified. Next step if wanted (one
launch): dump the children of the `HudLowerLeft`, `HudBottomCenter` (null)
children and the healthammocenter panel to find its id.

Follow-up (2026-10-15, one launch, job `state/render/0805fc4aa60b19f4/1792015140673`,
the new default look plus dumps via `pnpm clip … --debug-cmd`): dumps of
`HudLowerLeft` → `HudMoney`, `Status`; `HudBottomCenter` → (null),
`HudVanityLoadout`, (null); `HudBottomRight` → `HudWeaponSelection`.
`HudHealthAmmoCenter`, `HudSpecplayerParentContainer`, `HudSpecplayer__Bg`,
`HudSpecplayer` and `HudWeaponPanel` are not panel ids (the dump falls back
to the `Hud` root). The health/name bar sits under one of `HudBottomCenter`'s
unnamed panels, which no id reaches, and the CSS class names were not found
in run 2. **Leftover: the observed player's name next to health stays
visible in the default look.** Frames of that job: cards gone from the first
frame, timer and score, radar, money, health/armor, ammo, weapon list and
killfeed present.

### In-play HUD (2026-10-15, two launches)

Target: `docs/hud-reference-inplay.webp`. Panel ids come from the game's
compiled layouts, decoded offline: `pak01_dir.vpk` gives
`panorama/layout/hud/hudteamcounter.vxml_c` and `hudhealthammocenter.vxml_c`
(archive 386), whose body is an LZ4 block; its strings list every `id` and
`class`. HLAE's `panelClassName` matches the C++ panel class (`Frame`,
`Label`, …), not CSS classes, which is why run 2's class names were "not
found"; `panelId` matches only the first panel with that id.

Run 3 (`spikes/out/1-8e8743a8-5669-6437-1792016911153`, `--panorama`, cfg
body `cl_draw_only_deathnotices 0` and `cl_radar_square_when_spectating 0`):
dumps `TeamLargeCT` → `Avatar0`…`Avatar9`, `TeamLargeT` → `Avatar10`…`Avatar19`,
`EquipmentInfo` (a `Frame`) → two (null), `HealthBarContainer` → (null),
`HealthBar`, (null), `jsHudSpecplayer__Bg` → four (null),
`AnimBackgroundContainer`, `WeaponName`.

| Window (video s) | Scheduled (cumulative) | Result |
|---|---|---|
| 0 (0–2) | baseline | radar round (the cfg-body line works); cards with name, health, money, weapon, armor; bottom bar with name, avatar, weapon name |
| 1 (2–4) | `cl_show_equipment_value 0` | no visible change |
| 2 (4–6) | `… panelId=EquipmentInfo opacity=0` | equipment gone from the first card only |
| 3 (6–8) | `… panelId=HealthBarContainer opacity=0` | first card's health only |
| 4 (8–10) | `… panelId=jsHudSpecplayer__Bg opacity=0` | observed name and weapon name gone from the bottom bar |
| 5 (10–12) | `… panelId=HudSpecplayer__Avatar opacity=0` | centre circle shows the team emblem, as in play |

The radar is round, centred and rotates with the view across the run.

Final render (launch 2, `pnpm clip` with the new default,
`state/render/0805fc4aa60b19f4/1792017026781`): `panelClassName=Frame`,
`panelId=jsHudSpecplayer__Bg`, `panelId=HudSpecplayer__Avatar`. Frames:
equipment gone from all ten cards; avatars, dead state, timer, score and
alive counts present; bottom bar = health, team emblem, ammo; radar round;
money, weapon list and killfeed present; flashes on frames 180 and 238 as
expected. Still visible (no id reaches them): names above the card avatars,
the health number under each card, the marker under the observed player's
card. The "1 vs 0" line under the score in the 2023 reference is not drawn.

## Chained takes: one launch, several takes (2026-10-15)

**Pass.** One guarded launch renders every take of a demo (PLAN.md §5).
CS2 PatchVersion 1.41.9.1 (ClientVersion 2000932), HLAE 2.192.8.0,
FFmpeg 9.0.1 (gyan.dev essentials), demoparser2 0.42.0.

Mechanism (`src/render/controller/cfg.ts` `jobCfgs`):
- The main cfg schedules take 0.
- Each take's record end schedules `exec <next take cfg>`. That cfg runs
  `mirv_cmd clear`, points the recorder at its own ffmpeg settings slot
  (`mirv_streams record screen settings croclipN`, each slot defined with
  its own video path in the main cfg body), then `demo_gototick` (forward
  or back), and schedules its own spectate, panel styling, record and
  next step.
- Clearing before every seek means a backward seek never replays an earlier
  take's commands. Clearing from inside a scheduled `exec` works.

Command: a scratch script calling the real `render()` (guards included) on
the 11 Oct de_mirage demo (`9fa533e0…`, build 14190). Takes: R5 2k
(ticks 36673–37403) → R10 3k (59854–62360) → R5 again (a rewind of about
23,000 ticks). The R5 and R10 clips were then posted by `runJobs` from
their captures and are library clips 50 and 51.

| Measure | Result |
|---|---|
| Launch, all three takes, to game gone | 77 s (load 13 s, take 0 seek 6 s after load) |
| Forward seek, take 0 → 1 (record end → "Demo Skipping finished") | 2.2 s |
| Backward seek, take 1 → 2 (23k ticks back) | 1.2 s: a rewind is no slower than a forward seek |
| Frames per take vs requested | 746 / 2411 / 746: exact; every take validated |
| First frames after a seek | not black (mean luma 113–141 from frame 0) |
| Audio | WAV length = video length per take (±0.01 s); normal level (−22 to −25 dB) in the first 300 ms, so no silent gap after a seek |
| Repeat of R5 after the rewind vs the first R5 | frame-aligned (PSNR 32.4 dB at offset 0, 23.5 at +1); not bit-identical (25–32 dB): playback detail differs, timing does not |
| Settle | the existing 2 s (`SETTLE_TICKS`) was enough after both forward and backward seeks; no longer settle needed |

Checked on the output: clip 51 shows all three kills in the killfeed at
their windows and the round win; clip 50 shows both kills. The second take
spectated its own slot after the seek.

## Reels: many takes from other players' views (2026-10-15)

**Pass.** One launch rendered both reels of the 11 Oct de_mirage demo:
34 takes (16 deaths from the killer's view, 18 kills from the victim's
view), in tick order with 5 backward seeks where kill takes overlapped.
Every take validated; 506 s from launch to the last take, 527 s to game
gone. Captured with 10 s before each event; the window was then set to
7 s (Peder) and the reels were posted from the same captures, trimmed
(the reel render key names events and slots, not windows; the two
capture records were re-keyed once after checking slots and coverage).
Library clips 52 (deaths, 16 takes, 176.0 s) and 53 (kills, 18 takes,
162.0 s).

Checked against the parser: in every take the event falls 7.0 s in.
Deaths reel takes 1, 5 and 12 (R5 awitya AK-47, R12 Nhei- AK-47, R20
Nhei- M4A1-S): the overlay and the killfeed name the same killer, and
the view is the killer's (his weapon and HUD). Kills reel take 1 (R1,
HeavyGat): the victim's view before the kill, then the death camera.

**What the death camera shows** (kills reel, after the victim dies): the
view first drops with the body in first person, then holds a still view
from where the player fell, with the HUD dimming (about 1.3 s after the
kill in R1); in other takes it is a third-person camera over the body
(R7). Accepted by Peder as the end of a kills-reel take.

**Two failures on the way, both fixed:**
- A first launch got a relative demo path from a test script; CS2 could
  not open it and showed a dialog (Peder saw it). The controller waited
  for "loaded", timed out at 120 s and killed the game itself. Now the
  controller makes the path absolute, refuses before launch when the
  file is missing, and stops at once on "couldn't open file" in the
  console log.
- Post rejected the deaths reel for "black frames at 112.0 s": the 50 %
  sample fell exactly on a seam between two takes, where the fades meet
  in black. Reels now check frames mid-take.

**First real reels, de_anubis (`e3dc4b4e…`, the store's demo with the most
kills), 7 s windows, one launch:** 49 takes (20 deaths, 29 kills, 4
backward seeks), 620 s to game exit, 776 s with validation. Library clip
54 (deaths, 20 takes, 220.0 s) and clip 55 (kills, 29 takes, 261.0 s).
Six takes checked against the parser (deaths R1 and R17 HAALAMADRID, R30
BigVago; kills R5 sharkyONFiR3, R16 and R30 CappaTech): event 7.0 s into
each take, overlay and killfeed agree, the view is the killer's or the
victim's. Overtime rounds are included (only knife rounds are left out).

## M0.4 CS2 downloads a match from a share code (2026-10-25)

**Pass for the capability the gate exists for: `cs2.exe` launched
directly (no HLAE) with `-insecure` and `+csgo_download_match <code>`
downloads the match into `game/csgo/replays/`, complete, in 25-30 s, and
the owned-tree cleanup verified the game gone in all nine launches.** Two
findings shaped the contract: a download interrupted after the
`.dem.info` is written leaves that `.info` behind, and with it present
two later launches printed `Download container is corrupt!` and
downloaded nothing, while a launch after the operator moved the `.info`
away downloaded normally; and the game starts playing a demo as soon as
it has downloaded it. Neither launch without `-insecure` ran the
command. What the gate did not settle is listed under "Not run / open":
the production meaning of the "expired" line, a three-code launch, a
kill before the `.info` exists, and three of the four hand-over checks.

Script: `spikes/m0-4-cs2-download.ts`, written by Opus from the contract
in `docs/m6-mm-fetch.md`, run by the main session; edited twice during
the gate: the `gone?` grace from 15 s to 60 s before run 1, then a
`--gone-grace <s>` flag (default 60) before run 5b, because the startup
line `CWorkshopController failed to download item 327997965 result = 15`
matches the spike's generic gone filter on every launch (so every run
below that did not reach `done` ended as `gone?`, the spike's label, not
the game's verdict). Reports: `spikes/out/m0-4-run1`, `-run2-gone`,
`-run3-present`, `-run4-kill`, `-run5-retry`, `-run5b-retry-long`,
`-run5c-retry-clean`, `-run6-noinsecure`, `-run6b-noinsecure-long`, each
with `report.md`, `timeline.jsonl`, `args.json` and the launch's
`console.log` (gitignored; the numbers below are from the reports).
Reviewed by GPT-6.1 Sol (29 findings, "pass after fixes"): the corrupt
line restored, the counts and timings taken from the reports, and every
claim the reports do not carry marked as such.

Versions, from the reports: CS2 ClientVersion 2000935, PatchVersion
1.41.9.2, Node v24.21.0, `os.release()` 10.0.26100. Inputs, from the
session (not from the spike): the real code is the one code the Web API
chain holds for the main account (`CSGO-xFRvu-ZkHam-ssK4s-ujdiL-mHHnK`,
matchId 3850166708866122393, outcomeId 3850170963031228525, token 50754;
its demo was already in the store from the GC path), and the public
example code from `globaloffensive-sharecode`'s README
(`CSGO-vGqmL-vb2x2-nTQtU-e9dco-qWHzN`, matchId 3354591898827227340,
outcomeId 3354598500191961136) for the expired case.

### Launch (what the spike runs)

```
pnpm exec tsx spikes/m0-4-cs2-download.ts CSGO-xFRvu-ZkHam-ssK4s-ujdiL-mHHnK --out spikes/out/m0-4-run1
```

which spawns, as the spike's own child,

```
"…\game\bin\win64\cs2.exe" -insecure -novid -sw -width 1280 -height 720 -condebug
  +echo croclip_fetch_<stamp> +csgo_download_match CSGO-xFRvu-ZkHam-ssK4s-ujdiL-mHHnK
```

(`args.json` and the `[CommandLine]` line in each report carry it
verbatim; `Env keys removed: none`, so no `USRLOCALCSGO` was inherited).
The other runs add `--kill-after 22`, `--gone-grace 170` or
`--no-insecure`. The spike holds `state/.render.lock` across the launch,
the cleanup and a 30 s watch; the reports record its release at the end.
Per report, `cs2.exe` appears as the spike's child 0.5-0.6 s after the
spawn and the marker is in `console.log` at 3.1-3.3 s.

### Runs

Exit code 0 in all nine (the spike exits 0 on `done` or `gone?`). "gone
at" is the first poll that no longer saw the owned `cs2.exe`.

| Run | Setup | What the game did | Cleanup |
|---|---|---|---|
| 1 | real code, `-insecure`, file absent | `.info` at 14.4 s, `.dem` at 29.6 s (221,672,432 bytes, passes `readFileInfo` on that poll), `done` at 39.9 s | gone at 42.9 s, 10.4 s quiet |
| 2 | public expired code | `Full match info indicates that the match has expired!` at 8.8 s, 1 s after `Executing deferred download match`; no file | gone at 69.1 s, 10.2 s quiet |
| 3 | real code, pair present from run 1 | `Match is downloaded and can be watched immediately...` at 28 s, no file change, then playback | gone at 69.6 s, 10.1 s quiet |
| 4 | real code, pair moved out, `--kill-after 22` | `.info` at 9.7 s; the end reason `--kill-after 22s`; left: the `.info`, no `.dem`, no other name under `replays/` | gone at 24.4 s, 10.1 s quiet |
| 5 | real code, orphan `.info` present | `Executing deferred download match` at 8.6 s, `Download container is corrupt!` at 8.6 s; no file change | gone at 69.3 s, 10.1 s quiet |
| 5b | same, `--gone-grace 170` | the same two lines at 8.7 s; no file change | gone at 179.3 s, 10.1 s quiet |
| 5c | real code, orphan `.info` moved out | `.info` at 8.7 s, `.dem` at 25.0 s (same size, passes `readFileInfo`), `done` at 36.0 s | gone at 38.6 s, 10.2 s quiet |
| 6 | real code, pair moved out, `--no-insecure` | `DELAYED COMMAND: csgo_download_match` at 8.5 s, then no `Executing deferred download match`, no file | gone at 71.3 s, 10.1 s quiet |
| 6b | same, `--gone-grace 170` | the `DELAYED COMMAND` line at 7.6 s, then nothing | gone at 180.8 s, 10.0 s quiet |

Every report: one owned `cs2.exe` killed, zero extra kill rounds,
cleanup verified, 10.0-10.4 s of quiet, a 30 s watch with no late
`cs2.exe`, lock released. The process rows (sampled every 0.5 s plus the
snapshot's own 0.5-1 s): `steam.exe` present before the spawn; one
`cs2.exe`, ours, with our command line in `Win32_Process.CommandLine`;
nothing else appeared in any sample or watch. A process living shorter
than one sample would not have been seen.

### Answers to the gate questions

1. **Yes.** The file lands in `game/csgo/replays/` as
   `match730_003850170963031228525_0309642818_187.dem` with
   `…187.dem.info` next to it. `<A>` is the code's `outcomeId` padded to
   21 digits, as the contract read it; `<B>` (0309642818) and `<C>` (187)
   are not in the code (the code's token is 50754). The `.info`'s field 1
   equals the code's `matchId` (runs 1 and 5c). The `.info` appears
   first, about 1 s after `Executing deferred download match`; the `.dem`
   is first seen 15.2 s (run 1) and 16.3 s (run 5c) later, already at its
   final size and passing `readFileInfo`, with one recorded change. No
   `.bz2`, temporary name or partial `.dem` was seen under `replays/`.
   Whether the publication is atomic, and where the bytes are while they
   download, is unknown (only `replays/` was watched).
2. **With `-insecure`: yes (runs 1, 5c). Without: neither tested launch
   ran the command** (runs 6, 6b: scheduled at 8.5 s / 7.6 s, no
   `Executing deferred download match` before the kill at 71 s / 181 s).
   `-insecure` stays the fetcher's policy.
3. **One code: the complete file 29.6 s (run 1) and 25.0 s (run 5c) after
   the spawn**, 15.2 s and 16.3 s after the deferred command ran; `done`
   (10 s settle) at 39.9 s and 36.0 s. The spike's total time to exit is
   not in the reports; from the done time plus the 13 s cleanup and the
   30 s watch it is about 85 s, a planning figure. Three codes in one
   launch: not run.
4. Console lines, in order, for a fresh download (runs 1, 5c):
   `Executing deferred download match: <code>` →
   `MatchInfo Download prepared replays/<name>.dem.info...` →
   `Match is downloaded and can be watched immediately...` →
   `[Demo] Requesting playback of 'replays/<name>.dem'` →
   `Host activate: Playing Demo (replays/<name>.dem)` (34.4 s / 28.4 s):
   the game plays the demo it just downloaded. The success line also
   appears for a file that is already there (run 3), so it is not proof
   of a transfer; the files are. For the expired public code (run 2):
   `Executing deferred download match: <code>` →
   `Full match info indicates that the match has expired!`, no file.
   With an orphan `.info` (runs 5, 5b):
   `Executing deferred download match: <code>` →
   `Download container is corrupt!`, no file. Only the deferred line
   names the code; the other lines name the file or nothing. The main
   account's match on the render account is the normal case (run 1).
   Every launch also prints the game's own identity,
   `[SteamNetSockets] AuthStatus (steamid:76561197993878441): OK` at
   6.4-12.1 s; that is the SteamID64 of the account logged in to Steam
   on this PC (account id 33612713 in the registry, the render account
   per `pnpm check`; the reports show the number, not whose it is).
5. **Nine launches, nine verified cleanups**, see "Runs". Whether the
   game window was visible (`windowsHide: true` on a direct spawn) was
   not recorded.
6. One of the four hand-over checks is done; see "Ingest".
7. **A kill after the `.info` and before the `.dem` leaves the `.info`
   alone** (run 4: no `.dem`, no other name under `replays/`), and the
   next two launches with that `.info` present printed `Download
   container is corrupt!` and downloaded nothing (runs 5, 5b); after the
   operator moved the `.info` out, the next launch downloaded normally
   (run 5c). A kill before the `.info` exists: not run. An interrupted
   decompression: no intermediate file was ever visible, so it is not
   known whether run 4's kill hit a transfer or a decompression, and no
   partial `.dem` existed to test `readFileInfo`'s rejection on.
8. (phase 0) In the sampled snapshots: no `cs2.exe` other than ours, no
   hand-off to one parented by `steam.exe`, nothing in any 30 s watch;
   the surviving game's command line is ours, `-insecure` included.
9. (phase 0) `console.log` names the account (above) and each stage
   (above); attribution to a code is by order after the deferred line,
   exact with one code per launch.

### Ingest (question 6)

After run 6b the run 5c pair was put back into `replays/` (operator
step) and a real `pnpm grab` ran (the plan names `pnpm go`, which does
not fetch; the folders source runs in `pnpm grab`). Its output:
`folders: 0 demo(s) fetched`, `valve: 0 new match(es)`, `inbox
ingested`. `state/sources/folders.json` then holds the `.dem`'s path
with `"outcome": "in store"`, size 221672432; `sha256sum` of the `.dem`
is `7faef22a25ca78ab…`, and `state/demos.json` has that hash with
`originalName: valve-003850170963031228525_0309642818.dem.bz2`, `bytes:
221672432`; `demos/inbox/` was empty afterwards. So for this match the
Watch tab's `.dem` and the GC path's `.dem.bz2` hold the same bytes and
the folders source copied nothing. Not checked: a new demo reaching the
store exactly once, a stored code not being re-requested, and an archive
left in `replays/` not producing a second copy (registry counts before
and after were not taken). Those are phase 2 tests and phase 5 work.

### What this changes in the contract (folded into `docs/m6-mm-fetch.md`)

- **Orphan `.info` repair.** Before requesting a code, the fetcher looks
  for `match730_<padded outcomeId>_*.dem.info` with no complete `.dem`
  beside it; when its field 1 equals the code's `matchId`, the fetcher
  deletes that one file. This is the fetcher's only write under `game/`.
  Tested here only in the shape the gate produced (the `.info` present,
  the `.dem` absent, the operator moving the file); a partial or invalid
  companion `.dem`, the `.info`'s content in run 4 (not decoded there),
  and the automated repair itself are untested until phase 2. Without it
  two launches in a row downloaded nothing, with one console line
  (`Download container is corrupt!`) that no user would see.
- **One code per launch.** The game plays the downloaded demo at once;
  whether it would run a second queued download meanwhile is unmeasured.
  Until a three-code launch is measured, one launch per pending code,
  inside the same `pnpm grab` run, each under the full guard, lock,
  kill and quiet-period cycle; the budget in AGENTS.md becomes "one fetch
  launch per new matchmaking match".
- **Gone line.** `Full match info indicates that the match has expired!`
  after `Executing deferred download match: <code>` with no file is
  treated as `gone`, with the caveat that it was produced by a public
  2018 code, not by an expired main-account match; the 30-day pending
  rule remains the backstop, so a misread line can at most skip one
  match early, never lose a fresh one for long.
- **Timing.** The deferred command ran 8.6-14.4 s after spawn in the
  fresh runs; the idle rule (180 s) and the hard cap (300 s) were never
  reached in these runs and stay as design values.
- The spike's generic "failure word" filter is not for the code: the
  fetcher matches the exact lines above and nothing else.

### Not run / open

- Three codes in one launch (question 3): the main account's chain holds
  one code and the Web API cannot walk backwards; more codes need
  Peder's Watch tab. Until measured, one code per launch (above).
- The "expired" line for a main-account match that Valve has dropped.
- A kill before the `.info` exists; an identified mid-decompression
  kill; `readFileInfo` on a real partial `.dem`; a controller killed
  from outside (task manager); the window's visibility.
- Where the game keeps the bytes while downloading.
- Three of the four hand-over checks (above).

## First full packet crash (2026-10-31)

Not a gate: an investigation of renders that died with 0 takes. Fixed in
ingest (`src/ingest/full-packet.ts`).

- **Symptom.** Some demos fail every launch with `expected N take
  folder(s), found 0`. `console.log` ends right after the engine's own
  seek at playback start (`Demo Skipping: skipping to demo tick 0 …
  from full packet 1`, before the first scheduled command at tick 96)
  with `Disconnecting from server: NETWORK_DISCONNECT_HOST_ENDGAME` and
  `Demo playback finished`; CS2 writes
  `game/bin/win64/cs2_<date>_accessviolation.mdmp` (null read in
  `client.dll`, the same offset per build). Every launch does that seek;
  the same demos crash every time (b3abfffd0c66 and 2c61fd7ff6cb twice
  each on 2026-10-31, 68297716d51f twice on 2026-10-27).
- **Cause.** The first `DEM_FullPacket` (tick 1) of those demos carries
  a string-table snapshot with `instancebaseline` and `AnimAssetData`
  besides `userinfo`; in every demo that plays, it carries `userinfo`
  only (all 11 demos in the store on 2026-10-31: the two crashing ones
  are the only ones with the extra tables). Patch 14194, FACEIT demos.
  The Oct 27 crashes (a7862a5c8f78, 68297716d51f) have the same tables
  there (checked on the FACEIT downloads still in Downloads; the store
  copies had been pruned).
- **Fix, verified.** A copy of b3abfffd0c66 with those two tables dropped
  from the first full packet only (frame stored uncompressed, header
  offsets moved by the size change, every other byte unchanged; sha256
  c72a3bee5afa…) parses the same in demoparser2 0.42.0 (153 deaths both)
  and rendered `pnpm clip <copy> --top 1` (R5 4k, 1v2 clutch, clip 185) in
  one launch, 97 s, no crash dump; frames checked by eye.
- **Ingest.** Every new demo goes through the same rewrite before it is
  hashed, so the store holds and the hash names the playable demo; the
  run prints `first full packet fixed …`. Demos stored before 2026-10-31
  are not rewritten; one that crashes this way is re-ingested by hand
  (move the store file to `demos/inbox/`, drop its registry entry and
  `state/<sha>/`).

## End-of-match state in a chained launch (2026-11-01)

Not a gate: why clip 186 (de_inferno R17, 2026-10-31) showed the
end-of-match scoreboard for all of its 11 s. Fixed in `planTakes`
(`src/queue/job.ts`) and `reelTakes` (`src/reel/index.ts`).

- **What happened.** In the chained launch of fdda80c7d5df, take 23 (the
  kills reel's R17 kill at tick 127612) recorded to 127772 and the chain
  played on to 127788 before take 24 (the R17 highlight) seeked back to
  127116 (full packet 126721). The last `round_end` is 127752. Take 23's
  own frames show play to its end (the scoreboard appears later, with
  `cs_win_panel_match` at 127945), but take 24 recorded the end-of-match
  lineup from its first frame: once playback passes the last round end,
  a seek back, even to a full packet before it, does not undo CS2's
  end-of-match state.
- **Rerender.** `pnpm clip --rerender 186` alone in its launch (47 s)
  recorded the round correctly: both kills, then the VICTORY banner in
  the tail.
- **Scope.** Of the 40 chained launches on disk, 7 had one take past the
  match end, each already the last take; only this one had two.
- **Rule.** A take passes the match end when `endTick + MARGIN_TICKS +
  CHAIN_AFTER_TICKS >= last round_end` (`passesMatchEnd`). Such a take
  runs last. Reel takes end before it when their event does (the R17
  kills-reel takes now end at 127679 and 127703); a reel keeps at most
  one take past it. One unit per launch may pass it; another is deferred
  (no attempt spent, the demo stays open) and the next `pnpm go` gives it
  its own launch: a match-ending kill with both a highlight and a
  kills-reel take costs a second launch, in the next run.

## Parser 0.42.2 for CS2 build 14197 (2026-11-13)

**Passed.** Demos recorded after the CS2 update of 2026-11-11 (header
`patch_version` 14197) did not parse: `parseEvent` and `parseTicks`
threw `EntityNotFound` (one demo `ClassNotFound`) at the first entity
packet, while `parseHeader`, `listGameEvents` and `parsePlayerInfo`
worked. Three demos in the store were on that build and none parsed;
the failing matchmaking demo was complete and byte-equal to the copy the
game wrote to `replays/`.

- **Cause.** Build 14197's send tables use a `fixed8` encoder for 8-bit
  fields; demoparser2 0.42.0 reads them as varints and loses the entity
  stream (upstream LaihoE/demoparser issue 374, fixed by PR 375).
  Separately, three older demos failed with `MalformedMessage`: one
  `player_disconnect` event each with a `networkid` that is not valid
  UTF-8 (upstream issue 367).
- **Fix.** `@laihoe/demoparser2-win32-x64-msvc` 0.42.2 (npm, published
  2026-11-12) while `@laihoe/demoparser2` itself is still 0.42.0, whose
  loader requires the platform package without a version check. Pinned
  in `pnpm-workspace.yaml` → `overrides`; pnpm added the package to
  `minimumReleaseAgeExclude` by itself because it was a day old.
- **Checked.** With the 0.42.2 binary all six failing demos return
  rounds and deaths (the matchmaking demo: 29 `round_end`, 231
  `player_death`). On 12 demos that already parsed (every 30th file of
  the store) nine events and a `parseTicks` sample hash the same under
  0.42.0 and 0.42.2.
- **Cache keys.** `DEMOPARSER_VERSION` reads the main package and still
  says 0.42.0, so every cached parse stays valid; the demos that failed
  had no cache and are parsed with the new binary.
- **Retired (2026-12-14).** `@laihoe/demoparser2` 0.42.3 ships every
  platform binary at 0.42.3, so the override and its
  `minimumReleaseAgeExclude` entry are gone. On Linux, 0.42.0 failed on
  all 14 inbox demos (`EntityNotFound`, `IllegalPathOp`) and 0.42.3
  parsed five of them (dust2, ancient, mirage, inferno, anubis) into
  moments tables. 0.42.3 against the 0.42.2 Windows binary was not
  compared. `DEMOPARSER_VERSION` now changes, so every cached parse and
  track is parsed again once. It is one of the tool versions in every
  render key too, so every key changes once: a raw capture left by an
  unfinished job is captured again, and a clip given up on gets a fresh
  attempt budget. Clips the library holds stay held (by clip id).

## VR spike: a left and a right eye from one launch (2026-11-15)

**Open: not judged in the headset yet.** The question was whether a
first-person moment can be recorded once per eye for stereo 3D on a flat
screen in a VR headset. One launch, four takes of the same ticks, through
the controller's `render()` unchanged (HLAE 2.192.8, CS2 PatchVersion
1.41.9.7, 1920×1080@60, full HUD):

```
pnpm exec tsx spikes/vr-stereo.ts demos/store/<sha>.dem 72387 72707
```

`spikes/vr-stereo.ts` appends three lines to the look cfg: a
`mirv_script_load` of a generated mirv-script and two `mirv_streams
settings add ffmpeg` entries. The script's `mirv.events.cViewRenderSetupView`
handler returns the game's own view shifted 1.7 units (half of 6.4 cm)
along its right vector, and counts takes by the demo tick
(`mirv.getDemoTick()`) dropping below the record start.

- **A shifted take per eye works.** Takes 0 (left) and 1 (right) show
  parallax in the right direction: a near crate edge sits about 15 px
  further right in the left eye than in the centre view, the viewmodel
  60–120 px. The hook runs while spectating in-eye with TrueView forced.
- **Both eyes inside one frame failed.** Take 3 added two `normal`
  streams whose `beforeCommands` set the eye (`croclip_eye L` / `R`, a
  command the script registers) and whose `afterCommands` reset it. Both
  streams recorded (HLAE reported 1083 frames, 3 × 361), but `eyeL.mp4`,
  `eyeR.mp4` and the screen capture are the same centre view (PSNR
  48 dB). Whether the view hook does not run per stream pass or the
  commands run too late was not established.
- **Two playbacks are not identical.** Takes 0 and 2 (both left) match
  in timing (best PSNR at a frame offset of 0) and in geometry, but
  particles differ: fire, sparks and tracers are drawn differently each
  playback (PSNR 26 dB over the span). In stereo each eye therefore gets
  its own particles.
- **Smoke.** The span passes the edge of a smoke. With the camera shifted
  the smoke is drawn very differently per eye: a haze over the whole
  frame in one eye and a clear view in the centre take at the same frame,
  and after the death one eye fully inside it.
- **The controller with extra streams.** It reported `ok` and a verified
  cleanup, but take 3's validation failed as expected ("HLAE finished
  1083 frames for take 3, expected 360.0"): `FINISHED_RE` counts frames
  over all streams. A build that records more than the screen stream
  must change that check.
- **Output.** Takes 0 and 1 packed side by side with take 0's sound:
  `spikes/out/vr-stereo-<stamp>/cs-3d-test_sbs.mp4` (3840×1080@60,
  H.264; decodes cleanly). Not played in SteamVR Media Player by anyone.
- **Crosshair (second launch, same day).** Peder watched the first file:
  the screen mode works, the crosshair is disorienting (it sits at the
  same place in both eyes, so at infinite depth, over nearer things).
  `--pair --no-crosshair` records two takes with four commands scheduled
  after the first `spec_player` (`cl_show_observer_crosshair 0`,
  `crosshair 0`, `cl_crosshairusealpha 1`, `cl_crosshairalpha 0`): no
  crosshair in either take, checked on frames 150 and 220. Which of the
  four does it was not isolated. `spikes/vr-crosshair.ts` then draws a
  stand-in crosshair per eye, shifted by the disparity of what is aimed
  at: per frame the per-eye shift that best matches an 80×48 patch around
  the two eyes' aim points, a median over 11 frames, then a 7-frame mean
  (0–59 px over this span, median 2.6). Limits: it is not the player's
  own crosshair, it stays on after the death, and the shift jumps where
  the centre is smoke or a flat surface. Files
  `cs-3d-no-crosshair_sbs.mp4` and `cs-3d-depth-crosshair_sbs.mp4` in the
  second `spikes/out/vr-stereo-<stamp>/`; neither judged in the headset.
- **Peder's verdict on the crosshair:** no crosshair is best.
- **Not tested.** A depth stream for a synthesised second eye, flattening
  the viewmodel.

## VR180 spike: stereo 180° from cube faces (2026-11-15)

**Open: not judged in the headset yet.** One launch, eleven takes of the
same ticks in a 1080×1080 window, through `render()` unchanged (166 s,
cleanup verified; HLAE 2.192.8, CS2 PatchVersion 1.41.9.7):

```
pnpm exec tsx spikes/vr180.ts demos/store/<sha>.dem 72387 72707
pnpm exec tsx spikes/vr180-post.ts spikes/out/vr180-<stamp>
```

- **Capture.** The mirv-script's `cViewRenderSetupView` handler returns,
  per take, the game's view moved 1.7 units to one eye (along the
  player's roll-0 right vector, the same point for all of that eye's
  faces) and turned to one cube face: front, right, left, up, down, the
  cube oriented with the player's view, pitch included. The engine
  honours pitch past ±89° and roll (`rZ`). HUD and viewmodel are off
  (`cl_drawhud 0`, `r_drawviewmodel 0`, scheduled after the first
  `spec_player`): both are drawn relative to the view and would be in
  every face. CS2 took the square window.
- **Field of view.** In a square window the script's `fov` is read as a
  4:3 fov: 108 gives 2·atan(tan 54° · 3/4) = 91.8°. With the faces
  cropped to the centre 90° at that value the seams join; at 100° and
  more they do not. A calibration take (45° to the right) scanned with
  v360 and PSNR peaked at 114°, which is wrong; the scan was dropped.
- **Stitch.** Per eye the five faces as a 3×2 cubemap (back black) through
  FFmpeg `v360=input=c3x2:output=hequirect`, default face rotations, then
  the eyes side by side: `cs-vr180_180x180_3dh.mp4`, 4096×2048@60 H.264
  (2048×2048 per eye, the hardware H.264 decode limit of this PC's GPU).
  On frames 150 and 220 geometry, sky and smoke are continuous over the
  seams.
- **Sharpness.** 1024 px per 90° is about 11 px per degree; the headset
  resolves roughly 19–24. A sharper file needs faces larger than the
  1920×1200 desktop (not tested whether the game can render them) and
  HEVC, whose playback in SteamVR Media Player is unknown.
- **Expected defects, not looked for frame by frame.** Particles differ
  per playback (above), so they can break at a seam and differ between
  the eyes; the first person turns the whole 180° picture with every
  flick; no HUD, crosshair, killfeed or weapon.
- **Peder's verdict (in the headset):** not good. The seams are very
  visible in particles, things in the air look wrong, and his own rifle
  is missing. VR180 is dropped.

## VR copies of ten library clips (2026-11-15)

Peder's verdict on the flat-screen stereo test was that it works, best
without a crosshair, and he ordered VR copies of the ten best clips. Of
210 main-account highlights 93 still had their demo in the store, so the
ten are the highest-scored of those: clips 257, 214, 251, 228, 146, 258,
185, 359, 169, 221 (nine demos, ten launches, one of them a repeat of
clip 169).

```
pnpm exec tsx spikes/vr-clips.ts <no>...
pnpm exec tsx spikes/vr-clips.ts <no>... --repost spikes/out/vr-clips-<stamp>
```

`spikes/vr-clips.ts` records, per demo in one `render()` call, each clip
over its own span as left eye, a reset take, right eye, with the game's
crosshair off, stacks the eyes side by side and cuts them with the
library's own `segments()` / `postGraph()` and the clip's own action
windows (the speed-1 entries of the entry's `render.segments`). Output:
`library/vr/<no>-<slug>_sbs.mp4`, 3840×1080@60, H.264 CRF 18; the
library clip and `index.json` are not touched.

- **A seek back keeps the HUD's end state.** Without the reset take the
  right eye of clip 169 carried the round-won panel and a blank round
  clock from its first frame: the state at the clip's end, where the
  left take stopped. A 64-tick take over the start of the clip's round,
  between the eyes, puts it back. Round 1 starts too early for that
  (tick 66 in clip 257's demo); its reset take sat in the freeze time
  (ticks 360–424) and the HUD came out right there too.
- **Encoder.** `post()` encodes with `config.json` → `encoder`, which was
  `x265`; the first file came out HEVC. The run encodes with libx264
  itself, since HEVC playback in SteamVR Media Player is not established.
- **Frame counts.** The two eyes of clip 214 were 3363 and 3362 frames;
  up to 3 frames' difference is accepted and the shorter eye sets the
  length. Its file was made from the captures with `--repost`, without
  another launch.
- **Checked.** All ten decode cleanly, are within 0.02 s of their
  library clip's length, and show the same clock, score, player cards
  and killfeed in both eyes at 20 % and 70 % of the clip. None was
  watched in the headset by the agent.
- **Limits.** `aspect: "stretched"` would fail the size check (the run
  assumes native captures). A clip that runs past the match end is
  refused (its second eye would record the end-of-match screen). The
  particle and smoke differences between the eyes (above) apply to every
  clip.
