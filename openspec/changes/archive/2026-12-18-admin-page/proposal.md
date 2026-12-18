Issue: #9

# Proposal

## Why

The owner wants to see who plays the game and how: how many people have played and who they are,
who is playing now, where they connect from, every run they drive, the leaderboards and the state
of the game in general. The records server keeps none of that today: only players (the hash of
their key and a name), best times and lines, and the shared tyre marks.

The dev menu is also a risk on the live Cloudflare copy: anyone typing `dev` could change the car
and drive a time onto the shared leaderboard. #11 turns it off there as a stopgap; the owner wants
it back behind the same password as the admin page.

## What Changes

- The server keeps, from now on, for each player: when they were first and last seen, how many
  visits they have made (one per load of the game), their last IP address with the country and
  city Cloudflare reports, and the track they were last on. This changes decision 21 (the server
  kept only the hash of the key and a name).
- The game logs every run to the server when it ends: track, when it started, how it ended
  (finished, restarted or left), its time, gates cleared, and whether the car was tuned.
- While a race is open and the tab visible, the game tells the server every 30 seconds that the
  player is still there. "Playing now" is anyone heard from in the last minute.
- Everything is kept for now; how long to keep it is decided later.
- An admin page at `/admin`, linked from nowhere, asks for a password. A right password starts a
  30-day session (an `HttpOnly`, `Secure` cookie, renewed on use). The page is read only: counts,
  tracks, players, recent runs, who is online, and each track's leaderboard.
- The password is a Worker secret, `ADMIN_PASSWORD`: on Cloudflare from a GitHub secret passed by
  the "Deploy to Cloudflare" workflow, locally `admin` from `.dev.vars`. Without it, signing in is
  refused.
- On the Cloudflare copy the dev menu opens only with an admin session: signing in on the admin
  page is enough, and typing `dev` without one asks for the password. GitHub Pages and
  `npm start` keep the menu with no password.
- While any car setting differs from its config value, a finish is not a best: no time or line is
  posted to the leaderboard or kept in the browser. Tyre marks are still kept.
- Players are not told about the new data for now (owner's choice 5c).

## Capabilities

### New Capabilities

- `play-log`: what the server keeps about players' visits, runs and presence, and how the game
  sends it.
- `admin-page`: the password, the session, and the read-only page.
- `dev-menu-access`: where the dev menu opens and with what, and tuned finishes not counting.

### Modified Capabilities

None. `player-identity`'s requirements still hold: the server keeps no key, only its hash; what
it keeps beside the hash is the new `play-log`.

## Impact

- `server/`: new tables and columns, a visitor (IP, country, city) passed from the Worker to the
  records object, new routes for run logs, the heartbeat, admin sign-in and the admin overview.
- `shared/protocol.ts`: the new paths and shapes. The protocol number stays 1: the new requests
  are additive, and an older game simply does not send them.
- `src/`: the game sends run logs and the heartbeat; `src/dev/` gains the password route to the
  menu and the tuned-car check; the finish message says when a tuned time is not kept.
- A second page, `admin/index.html`, as a second Vite entry with no Babylon.js, left out of the
  GitHub Pages build.
- `vite.config.ts` (the second entry, and `ADMIN_PASSWORD=admin` in `.dev.vars`),
  `.github/workflows/deploy-cloudflare.yml` (the secret), README and `docs/design.md`.
- Builds on #11 (`src/dev/devAccess.ts`, `VITE_DEPLOY_TARGET`); rebased onto it when it merges.
- Human step: the owner adds the GitHub secret `ADMIN_PASSWORD` and runs "Deploy to Cloudflare".
