---
name: csclipper
description: Make real in-game highlight clips of the user's Counter-Strike 2 frags from their demos, on their own Windows PC, with csclipper (HLAE + FFmpeg). Use whenever the user asks for clips, highlights, frags, aces, a frag reel or fragmovie, a deaths or kills reel, or a film with friends from CS2 matches (FACEIT or Valve matchmaking), in any wording or language, such as "make clips of my frags", "clip what I just played" or "lag klipp av mine frags"; and when they ask to set up, run or fix csclipper.
version: "1.2"
---

# csclipper

csclipper is an open-source (MIT) command-line tool. It reads CS2 demos,
scores every round of the user's play, then launches CS2 with HLAE to
replay and record the best moments as real in-game video: mp4 clips, a
deaths reel (each death from the killer's view), a kills reel (each kill
from the victim's view), and a library page opened from disk. Everything
runs locally on the user's PC.

The agent must run on that PC (a local terminal agent on Windows 11 with
Steam and CS2). From a remote sandbox, say it cannot be done there.

## The default run

When the user asks for clips in any form, do this without asking for
permission at each step. Stop only where a step says so.

1. **Installed?** Look for `%USERPROFILE%\csclipper`. Missing: run
   [First-time setup](#first-time-setup), then continue here. Present:
   run `git pull --ff-only` and `pnpm install` in it (quietly picks up
   fixes), then `pnpm check` and fix what it names.
2. **Ready to launch?** All three must hold, or say exactly what the
   user has to do and stop:
   - Steam is logged in with the account `RENDER_STEAM_ID64` names
     (`pnpm check` shows which account is logged in).
   - CS2 is closed.
   - The FACEIT client is fully exited (tray icon → Exit), since its
     anti-cheat stops HLAE.
3. **Demos.** `pnpm grab`: it copies new demos from CS2's replays folder
   and the user's Downloads into `demos/inbox/`. If it finds none and
   the inbox is empty, tell the user how to get one (FACEIT: "Watch
   demo" in the match room; Valve matchmaking: Watch → Your Matches in
   CS2) and stop.
4. **Render.** Tell the user, once: "CS2 opens by itself now and
   records; keep your hands off the game window until it closes." Then
   `pnpm go`. One CS2 launch per new demo, a few minutes each. It renders
   every highlight that scores well (at least the best one), plus the
   deaths and kills reels. Already rendered demos are skipped.
5. **Report.** What was made, with clip numbers and what each is (as
   `pnpm go` lists them), and where to watch: `library\index.html` in
   the checkout, opened in a browser. Offer the follow-ups from
   [After the clips](#after-the-clips) in one line.

All commands run in `%USERPROFILE%\csclipper`.

## Safety: staying clear of VAC

HLAE injects into the game. VAC bans come from HLAE being loaded while
the game is on a VAC-secured server. csclipper is built so that never
happens:

- Every CS2 launch has `-insecure` (VAC off, secured servers
  unreachable); a launch without it is refused in code.
- A render only plays a demo file. Nothing connects to a server.
- csclipper alone starts HLAE, never into a running game: it refuses
  while CS2 or HLAE already runs, or while the FACEIT anti-cheat runs.
- It launches only on the account `RENDER_STEAM_ID64` names, checked
  against the logged-in Steam user, and kills the game when the job
  ends.

**A second Steam account is strongly suggested.** No ban from this is
known, but a VAC ban is permanent and Valve does not explain its
decisions. Recommend a second account during setup. If the user, told
that, still wants to render on their main account, that is their call:
set `RENDER_STEAM_ID64` to the same value as `STEAM_ID64`, and say once
that `pnpm check` will warn about it. Never pick the main account for
them.

Rules for the agent, never to be worked around:

- If csclipper refuses because the wrong account is logged in, tell the
  user to switch accounts in Steam. Never change `.env` to get past a
  refusal without the user asking for that account.
- Never close the user's game or the FACEIT client for them; ask.
- Never start HLAE or CS2 yourself, never remove `-insecure`, never edit
  the launch code to skip a check. Only csclipper's commands launch the
  game.
- Never try to get past FACEIT's bot check. FACEIT demos come from the
  user's own "Watch demo" click.
- SteamID64s and API keys go in `.env` only. Never write them into a
  tracked file, a commit, an issue or a report.

## First-time setup

About 20 minutes, mostly downloads. Ask only for what is needed:

1. **Accounts.** Ask for the user's own SteamID64: 17 digits starting
   `7656119`, under their name on Steam's account details page, or a
   `steamcommunity.com/profiles/<number>` link. Recommend rendering on a
   second Steam account (any free account with CS2 added to its library;
   it shares the CS2 install), logged in while clips render, and say why
   in one line (see Safety). If they have none yet, they make one and
   log in with it before step 4. If they choose their main account
   instead, it is the render account too.
2. **Install.** Tell the user what will be installed (git, Node, pnpm,
   then csclipper with HLAE and FFmpeg) and get one yes. Then, in
   PowerShell:
   1. Missing git or Node 22+: `winget install --id Git.Git -e` and
      `winget install --id OpenJS.NodeJS.LTS -e`, then open a new
      terminal so PATH picks them up.
   2. No pnpm: `corepack enable`.
   3. `git clone https://github.com/croahs/csclipper.git "$env:USERPROFILE\csclipper"`
   4. In that folder: `pnpm install`, then `pnpm prep`. Prep finds Steam
      and CS2 and downloads HLAE and FFmpeg into `tools/` (pinned
      versions, checksums verified). Without a terminal it cannot ask
      for the SteamIDs and says they are empty: that is expected.
3. **`.env`.** Set `STEAM_ID64` (the user's account) and
   `RENDER_STEAM_ID64` (the render account) in the checkout's `.env`.
4. **Check.** `pnpm check` prints what is installed, what is missing
   and the logged-in account, without IDs. Fix what it names.
5. If the user has never launched CS2 on their main account on this PC,
   ask them to do it once: their crosshair and viewmodel are read from
   it.

After setup, the checkout's `README.md`, `GUIDE.md` and
`docs/modules.md` are the full reference; read them locally when
something here is not enough.

## After the clips

| The user asks for | Command |
| --- | --- |
| A copy for Discord or phones, under 20 MB, with a caption | `pnpm share <n>` |
| 9:16 for Reels, TikTok, Shorts | `pnpm vertical <n>` |
| A shorter copy | `pnpm cut <n> <from> <to>` |
| The week's best kills cut to music | `pnpm music` once, then `pnpm week` (tracks are CC BY: pass on the credit line it prints) |
| Where they die on each map | `pnpm deathmap` |
| Remove a clip | `pnpm drop <n>` |
| Star, trim or delete on the page | `pnpm library`, then http://127.0.0.1:8765/ |

A clip already in the library is never re-rendered because a setting
changed. `pnpm clip --rerender` re-renders named clips; use it only when
the user asks for those clips by number.

## A film with friends

When the user wants a film of a group ("make a film of us"):

1. Friends' SteamID64s into `.env` as `FILM_STEAM_ID64S`,
   comma-separated.
2. The demos played together into `demos/inbox/` (`pnpm grab` helps).
3. Same launch checks as the default run, then `pnpm film`
   (`pnpm film --dry-run` first shows each player's ranked list). Per
   player up to 20 highlights and 5 bloopers, from their own view.
4. Report clips per player by name, highlights and bloopers apart. The
   user picks: `pnpm film:pick`, then http://127.0.0.1:8765/film.html.
5. When they have picked: `pnpm film masters` renders an edit-grade
   `.mov` of each picked clip into `library/film/masters/<player>/`.

## When something fails

- `pnpm check` first.
- Failures are listed in `state/failures.json`;
  `pnpm go --retry-failed` retries them.
- Renders that start failing right after a CS2 update usually need a
  newer HLAE (the pin is in `src/cli/setup.ts`). Say so rather than
  patching around it.

## Optional automation

- Valve matchmaking: `pnpm prep --valve` asks for a Steam Web API key,
  the match-history auth code and a recent share code, and says where
  each comes from. Then `pnpm grab` fetches new matchmaking demos
  itself, one short CS2 launch per match on the render account (the
  launch checks apply). It needs a terminal the user can type in, or
  the user fills the three values in `.env`.
- FACEIT: `FACEIT_API_KEY` in `.env` makes `pnpm grab` list new
  matches and print the room link of each one whose demo is missing.
  The user still clicks "Watch demo".
