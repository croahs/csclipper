# csclipper

Automatic highlight clips from your CS2 demos. Drop a demo in, run one
command, and CS2 replays your best rounds through HLAE and records real
in-game video: every highlight that scores well, a deaths reel (every
death of yours from the killer's view) and a kills reel (every kill of
yours from the victim's view). The clips land in a library page you open
from disk.

Everything runs on your own PC: a Node command line, CS2, HLAE and
FFmpeg. No account, no cloud, no AI tools.

**New here?** [GUIDE.md](GUIDE.md) walks through the first time, step
by step, with a one-line setup. The rest of this page is the short
version.

## You need

- Windows 11 with Steam and Counter-Strike 2 installed.
- A second Steam account to render on, strongly suggested. [Why](#why-a-second-steam-account).
- Node 22 or newer, pnpm and git. (Node from nodejs.org; then
  `corepack enable` gives you pnpm.)
- The final encode is H.265 (x265) on the CPU, about 5x slower than real time. It runs in the background behind the CS2 launches, which never wait for it, so the game is done early and the last encodes finish afterwards.

## Set up

One line in Windows Terminal (it installs git and Node when missing,
enables pnpm, clones into `~\csclipper`, and runs the setup;
[setup.ps1](setup.ps1) is short enough to read first):

```powershell
irm https://raw.githubusercontent.com/croahs/csclipper/main/setup.ps1 | iex
```

By hand, the same thing:

```
git clone https://github.com/croahs/csclipper.git
cd csclipper
pnpm install
pnpm prep
```

`pnpm prep` finds Steam and CS2, downloads HLAE and FFmpeg into `tools/`
(pinned versions, checksums verified), and asks for two SteamIDs: your own
account and the render account. Paste the 17-digit SteamID64 or your
profile link in the `steamcommunity.com/profiles/<number>` form. They go
into `.env`, which stays on your PC.

If you have never launched CS2 on your main account on this PC, do it
once: your crosshair and viewmodel are read from its saved settings.

`pnpm check` prints what is installed, what is missing and which Steam
account is logged in. Run it whenever something does not work; it prints
no IDs or keys.

## Make clips

1. Get a demo. On FACEIT, open the match room and click "Watch demo"
   (the FACEIT client saves it into CS2's folder) or download it. Valve
   matchmaking demos download from the Watch tab inside CS2. Drop the
   file into `demos/inbox/` (`.dem`, or zipped as `.zip`, `.bz2`, `.gz`,
   `.zst`). `pnpm grab` copies new demos from CS2's folder and your
   Downloads into the inbox for you.
2. Log in to Steam with the render account and close CS2.
3. Run `pnpm go` and keep your hands off the game window while it
   records. One CS2 launch per demo, a few minutes each.
4. Open `library/index.html`.

`Make clips.cmd` in the repo root does steps 3 and 4's commands on a
double-click (`pnpm grab`, then `pnpm go`; the window stays open).
`pnpm go` again later renders only what is new. `pnpm drop <clip number>`
removes a clip. `pnpm share <clip number>` makes a copy that plays in
Discord, browsers and phones and fits a 20 MB upload, with a caption to
paste. `pnpm vertical <clip number>` makes a 9:16 copy for Reels, TikTok
and Shorts, `pnpm cut <clip number> <from> <to>` a shorter copy,
`pnpm week` cuts the week's best kills into a short fragmovie timed to
music (`pnpm music` fetches the default tracks; they are CC BY, so post
the credit line it prints with the video), and
`pnpm deathmap` draws where you die on each map. Run `pnpm library` to
star, trim and share clips from the page itself. More commands and every
setting (`config.json`) are in
[docs/modules.md](docs/modules.md).

## A film with your friends

1. Put your friends' SteamID64s in `.env` as `FILM_STEAM_ID64S`,
   comma-separated (`.env.example` has the line).
2. Drop the demos you played together into `demos/inbox/` as above.
3. Run `pnpm film` (render account, CS2 closed, as for `pnpm go`).
   `pnpm film --dry-run` first shows each player's ranked list.
4. Run `pnpm film:pick` and open the film picker,
   http://127.0.0.1:8765/film.html: each player's selected highlights
   and bloopers as cards, a toggle under each to pick it for the edit,
   saved as you go. (Or, watching clips on the library page, press
   **F** or the **Add to film** button under the player.)
5. Run `pnpm film masters` (CS2 closed again): an edit-grade `.mov` of
   each picked clip lands in `library/film/masters/<player>/`, ready for
   DaVinci Resolve.

Each player gets his 20 best moments across all those demos, scored for
an audience (fast multi-kills count most, an ordinary clutch little),
scoring 40 or more (fewer if he has fewer that good),
and his 5 best bloopers (teamkills, deaths by his own grenade or a fall,
50+ damage from his own grenade, sprays without a kill, standing behind enemies without a kill), if he
has any that funny, all from his own view, one CS2 launch per demo. They
land in the same library: pick a player under "Player" and "Bloopers"
under "Kind". Clips already in the library are kept, never made again;
more demos later only add what is newly among a player's best. A master
is the whole moment at real speed with 2 s to spare on each side, no
fast-forward, fades or text, captured near-lossless.

## Why a second Steam account

HLAE injects into the game to drive the camera and record. VAC bans come
from HLAE being loaded while the game is on a VAC-secured server. What
csclipper does so that never happens:

- Every CS2 launch has `-insecure`, which switches VAC off and makes
  joining a secured server impossible. A launch without it is refused
  in code.
- A render only plays a demo file (`+playdemo`). Nothing connects to a
  server, not even a fetch launch, which only downloads a demo.
- HLAE is started by csclipper alone, never injected into a game you are
  playing: launching is refused while CS2 or HLAE is already running,
  and while the FACEIT client's anti-cheat runs.
- The game is launched only on the account `RENDER_STEAM_ID64` names,
  checked against the logged-in Steam user, and is killed when the job
  ends, so a clean game is what you start next.

We know of no ban from this, and HLAE has been used for CS movies for
fifteen years. But a VAC ban is permanent and Valve does not explain its
decisions, so a second account is strongly suggested: a free Steam
account with CS2 added to its library is enough, and it shares this PC's
CS2 install. To render on your main account anyway, set
`RENDER_STEAM_ID64` to the same SteamID64 as `STEAM_ID64`; `pnpm check`
then warns, and the risk is yours. Either way, while clips render you
cannot be playing.

## When something breaks

- Run `pnpm check` first.
- HLAE breaks on CS2 updates. If renders start failing right after one,
  a newer HLAE is needed: the pin lives in `src/cli/setup.ts`.
- A render that failed is listed in `state/failures.json` with its attempt
  folder under `state/render/`; `pnpm go --retry-failed` tries again.
- Open an issue with the `pnpm check` output and the failure entry.

## Valve matchmaking automation (optional)

With `STEAM_WEB_API_KEY`, `STEAM_MATCH_AUTH_CODE` and
`STEAM_LAST_SHARE_CODE` in `.env` (`Set up matchmaking.cmd`, or
`pnpm prep --valve`, asks for them and says where they come from),
`pnpm grab` fetches your new matchmaking demos itself: one short CS2
launch per new match on the render account, with `-insecure`, in which
the game downloads the demo into its own `replays/` folder as the Watch
tab would; then the game is closed and the demo goes to the inbox.
[GUIDE.md](GUIDE.md#valve-matchmaking-demos-on-their-own-optional) has
the steps and links.

## FACEIT automation (optional)

With a FACEIT Data API key in `.env`, `pnpm grab` lists your new matches
and prints the room link of each one whose demo you do not have yet.
Downloading them automatically through your own logged-in browser
(`pnpm grab --login` once, then `pnpm grab --browser`) no longer works:
since October 2026 FACEIT runs a bot check behind "Watch demo" that fails
in an automated browser, and this tool never tries to get past one. The
click in your own browser works as before.
See [docs/faceit-api.md](docs/faceit-api.md).

## How it works

[PLAN.md](PLAN.md) is the design, [docs/modules.md](docs/modules.md) maps
the code, [docs/scoring-notes.md](docs/scoring-notes.md) explains the
ranking. MIT licensed.
