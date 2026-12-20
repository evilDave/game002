# play-log Specification

## Purpose

Lets the owner see who plays and how: each player's visits and where they connect from, who
is playing now, and every run they drive. Lets each player see their own recent runs.

## Requirements

### Requirement: Visits and presence kept

The server SHALL keep, for each player, when they were first and last seen, how many visits they
have made, and the IP address, country and city of their latest request. Every request carrying a
player key SHALL count as seeing the player; each load of the game SHALL count as one visit. The
IP address, country and city SHALL come from what Cloudflare reports, never from what the browser
claims.

#### Scenario: A new player's first visit

- **WHEN** a browser with a new player key loads the game
- **THEN** the server keeps the player with first and last seen set to now, one visit, and the
  request's IP address, country and city

#### Scenario: A browser claims another address

- **WHEN** a request carries its own `X-Visitor-Ip` header
- **THEN** the server keeps the address Cloudflare reports, not the one claimed

### Requirement: Heartbeat while playing

While the game is open, in the foyer or racing, and the page is visible, the game SHALL tell the server every 30 seconds that
the player is still there, and on which track. A player heard from in the last 60 seconds SHALL
count as playing now.

#### Scenario: Playing

- **WHEN** a player has the game open and the page is visible
- **THEN** the game sends a heartbeat at once and every 30 seconds after

#### Scenario: Tab hidden

- **WHEN** the player switches to another tab
- **THEN** the heartbeats stop, and a minute after the last one the player no longer counts as
  playing now

### Requirement: Every run logged

The game SHALL log each run that reached "go" once, when it ends: finished (with its time),
restarted, or left (for the foyer, or the page closed). The server SHALL keep, per run, the player, the track, when
it started and ended by the server's clock, how it ended, the finish time for a finished run, the
gates cleared, and whether the car was tuned.

#### Scenario: Finished run

- **WHEN** a player finishes a run in 74.2 seconds with all 9 gates
- **THEN** the server keeps a run that ended `finished`, with 74.2 seconds and 9 gates

#### Scenario: Restart mid-run

- **WHEN** a player restarts after 20 seconds, having cleared 3 gates
- **THEN** the server keeps a run that ended `restarted`, started 20 seconds before it ended, with
  3 gates

#### Scenario: Restart in the countdown

- **WHEN** a player restarts before "go"
- **THEN** no run is logged

#### Scenario: Restart after finishing

- **WHEN** a player restarts after a finish
- **THEN** no second run is logged for that finish

#### Scenario: Page closed mid-run

- **WHEN** the player closes the page during a run
- **THEN** the game sends the run as `left` while the page closes

### Requirement: Log entries checked

The server SHALL refuse a run log whose ending is not one of finished, restarted or left, whose
elapsed time is outside 0 to 3600 seconds, whose gates cleared is outside 0 to the track's gate
count, or whose track is unknown.

#### Scenario: Too many gates

- **WHEN** a run log claims 12 gates on a track with 9
- **THEN** the server refuses it and keeps nothing

### Requirement: Players see their own recent runs

The foyer SHALL show the player their last 5 runs on the stage, newest first, below the
leaderboard: how long ago each ended, the time of a finish or how a run that did not finish
ended and how many gates it cleared, a star on a run that was a new best, and "tuned" on a run
driven with the car tuned. With shared records the server SHALL give a player only their own
runs, found by their player key; a run SHALL be starred when it was an untuned finish faster than
every earlier untuned finish the player logged on the track and than any best kept from before it
ended. Without the server the game SHALL keep the last 5 runs in the browser. On an upright phone
the list SHALL be folded away under its heading, which opens it.

#### Scenario: Only the player's own runs

- **WHEN** two players have driven the same stage and one asks for their recent runs
- **THEN** the server answers with that player's runs only

#### Scenario: A new best

- **WHEN** a player finishes in 68 seconds after earlier untuned finishes of 70 and 72 seconds
- **THEN** that run shows with a star, and the earlier 72 does not

#### Scenario: Tuned run

- **WHEN** a player finishes faster than ever with the car tuned in the dev menu
- **THEN** the run shows marked "tuned", without a star, and later finishes are judged without it

#### Scenario: Without the server

- **WHEN** the game plays with records kept in the browser and the page is reloaded
- **THEN** the foyer still shows the last runs driven in that browser
