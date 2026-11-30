---
name: csclipper
description: Turn a player's Counter-Strike 2 demos into real in-game highlight clips on their own Windows PC with csclipper (HLAE + FFmpeg). Use when the user wants clips, highlights, a frag reel, a deaths or kills reel, a short fragmovie, or a film with friends made from CS2 demos (FACEIT or Valve matchmaking), or asks to set up, run or fix csclipper.
version: "1.0"
---

# csclipper

csclipper is an open-source (MIT) command-line tool. It reads CS2 demos,
scores every round of the user's play, then launches CS2 with HLAE to
replay and record the best moments as real in-game video. Output: mp4
clips, a deaths reel (each death from the killer's view), a kills reel
(each kill from the victim's view), and a library page opened from disk.
Everything runs locally; no account, no cloud.

Once installed, the checkout's `README.md`, `GUIDE.md` and
`docs/modules.md` are the full reference; read them locally when
something here is not enough.

## Requirements

- Windows 11 with Steam and CS2 installed. The agent must run on that PC
  (a local terminal agent). It cannot be done from a remote sandbox.
- A **second Steam account** (the render account) with CS2 in its
  library. A free new account is enough.
- git, Node 22+ and pnpm (set up in step 2 below when missing).

## Hard safety rules

HLAE injects into the game. An account that reaches a VAC-secured server
with HLAE loaded can be banned permanently. csclipper guards against
this; never work around its guards:

- Never render or fetch on the user's main account. Steam must be logged
  in with the render account (`RENDER_STEAM_ID64`). If csclipper refuses
  because the wrong account is logged in, tell the user to switch
  accounts in Steam. Do not edit `.env` to make the IDs match.
- CS2 must be closed, and the FACEIT client fully exited (tray icon →
  Exit), before `pnpm go`, `pnpm film` or `pnpm grab`. If either is
  running, say so and stop; never kill the user's game for them.
- Never start HLAE or CS2 yourself, never remove `-insecure`, never edit
  the launch code to skip a check. Only csclipper's commands launch the
  game.
- Never try to get past FACEIT's bot check. FACEIT demos come from the
  user's own "Watch demo" click.
- SteamID64s and API keys go in `.env` only. Never write them into a
  tracked file, a commit, an issue or a report.
- While clips render, the user must keep their hands off the game
  window. Say so before every render.

## Set up (first time)

1. Ask the user for their own SteamID64 (17 digits starting `7656119`,
   or a `steamcommunity.com/profiles/<number>` link), and confirm Steam
   is logged in with the render account. The SteamID64 is under the
   user's name on the Steam account details page. The render account is
   any second Steam account with CS2 added to its library.
2. Install, in PowerShell. Tell the user what each step installs and get
   a yes first:
   1. Missing git or Node 22+: `winget install --id Git.Git -e` and
      `winget install --id OpenJS.NodeJS.LTS -e`, then open a new
      terminal so PATH picks them up.
   2. No pnpm: `corepack enable`.
   3. `git clone https://github.com/croahs/csclipper.git "$env:USERPROFILE\csclipper"`
      (or `git pull --ff-only` in it when it is already there).
   4. In that folder: `pnpm install`, then `pnpm prep`. Prep finds Steam
      and CS2 and downloads HLAE and FFmpeg into `tools/` (pinned
      versions, checksums verified). Without a terminal it cannot ask
      for the SteamIDs and prints that they are empty: that is expected.
3. In `%USERPROFILE%\csclipper\.env`, set `STEAM_ID64` (the user's
   account) and `RENDER_STEAM_ID64` (the render account; `pnpm check`
   shows which account is logged in). They must differ.
4. Run `pnpm check` in the checkout. It prints what is installed, what
   is missing and the logged-in account, without IDs. Fix what it names
   before going on.
5. If the user has never launched CS2 on their main account on this PC,
   ask them to do it once: their crosshair and viewmodel are read from
   it.

All commands below run in `%USERPROFILE%\csclipper`.

## Make clips

1. Demos: `pnpm grab` copies new demos from CS2's replays folder and
   the user's Downloads into `demos/inbox/`. The user can also drop a
   `.dem` (or `.zip`, `.bz2`, `.gz`, `.zst`) there. FACEIT: the user
   clicks "Watch demo" in the match room. Valve MM: Watch → Your Matches
   in CS2, or the optional automation below.
2. Check the rules above: render account logged in, CS2 and FACEIT
   closed.
3. `pnpm go`. One CS2 launch per new demo, a few minutes each. It
   renders every highlight that scores well, plus the deaths and kills
   reels, and lists the clips with their numbers when done. Running it
   again renders only what is new.
4. Point the user to `library\index.html` (open it in their browser).
   Report what was made, with clip numbers.

If a render fails: `pnpm check` first; failures are listed in
`state/failures.json`; `pnpm go --retry-failed` retries. Renders that
start failing right after a CS2 update usually need a newer HLAE (the pin
is in `src/cli/setup.ts`): say so rather than patching around it.

## After the clips

| Ask | Command |
| --- | --- |
| Copy that plays in Discord/phones, under 20 MB, with a caption | `pnpm share <n>` |
| 9:16 copy for Reels, TikTok, Shorts | `pnpm vertical <n>` |
| Shorter copy | `pnpm cut <n> <from> <to>` |
| Week's best kills cut to music | `pnpm music` once, then `pnpm week` (tracks are CC BY: pass on the credit line it prints) |
| Where the player dies on each map | `pnpm deathmap` |
| Remove a clip | `pnpm drop <n>` |
| Star, trim, delete from the page | `pnpm library`, then http://127.0.0.1:8765/ |

A clip already in the library is never re-rendered because a setting
changed. Re-rendering takes an explicit `pnpm clip --rerender` naming the
clips; only do that when the user asks for those clips by number.

## A film with friends

1. Friends' SteamID64s into `.env` as `FILM_STEAM_ID64S`,
   comma-separated.
2. The demos played together into `demos/inbox/`.
3. `pnpm film --dry-run` shows each player's ranked list; `pnpm film`
   renders (same launch rules): per player up to 20 highlights and 5
   bloopers, from their own view.
4. The user picks clips: `pnpm film:pick`, then
   http://127.0.0.1:8765/film.html.
5. `pnpm film masters` renders an edit-grade `.mov` of each picked clip
   into `library/film/masters/<player>/`.

Report clips per player by name, highlights and bloopers apart.

## Optional automation

- Valve matchmaking: `pnpm prep --valve` asks for a Steam Web API key,
  the match-history auth code and a recent share code (it says where
  each comes from). Then `pnpm grab` fetches new MM demos itself, one
  short CS2 launch per match on the render account. Run it in a real
  terminal the user can type in, or have the user fill the three values
  in `.env`.
- FACEIT: a FACEIT Data API key in `.env` (`FACEIT_API_KEY`) makes
  `pnpm grab` list new matches and print the room link of each one whose
  demo is missing. The user still clicks "Watch demo".
