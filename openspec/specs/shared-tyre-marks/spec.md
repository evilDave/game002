# shared-tyre-marks Specification

## Purpose

Keeps one picture per track of every tyre mark laid by every player, so the ground shows where
everyone has driven and the most-driven lines build up over time.

## Requirements

### Requirement: Every run's marks are shared

The marks of every run, finished or not, by every player SHALL be added to one shared picture per
track kept by the server. Marks SHALL never be taken out of it, except by clearing it during
development or by the admin, and except that the track crew fades marks on tarmac and gravel and
keeps each pixel within its surface's most (see `track-maintenance`). The picture SHALL NOT record
which player or run laid which mark.

#### Scenario: Unfinished run

- **WHEN** a player drives part of a track and restarts
- **THEN** the marks they laid are added to the shared picture

#### Scenario: Two players

- **WHEN** two players drive the same track
- **THEN** the shared picture holds both players' marks

### Requirement: Same look as drawn in the game

A mark added to the shared picture SHALL look the same as when the game draws it while driving:
the same width, colour and darkness, with later marks laid over earlier ones.

#### Scenario: Reload after driving

- **WHEN** a player drives, waits for their marks to be sent, and reloads the game
- **THEN** their marks look as they did before the reload

### Requirement: Marks sent when a run ends

The game SHALL draw the player's marks at once, and SHALL send them to the server when a run
restarts or finishes, and when the page is closed. A long run SHALL also send its marks so far
whenever they grow past a size small enough to send as the page closes. Marks that fail to send
SHALL be sent again with the next send in the same visit.

#### Scenario: Short run

- **WHEN** a player drives for 20 seconds and restarts
- **THEN** that run's marks reach the server in one request

#### Scenario: Long run

- **WHEN** a player drives for several minutes without restarting
- **THEN** their marks reach the server in a few requests during the run, and the rest when it
  ends

#### Scenario: Server briefly unreachable

- **WHEN** a send fails
- **THEN** the game keeps those marks and sends them with the next send

### Requirement: Other players' marks appear

The game SHALL load the shared picture when it starts, and SHALL fetch the parts that changed
each time a run restarts, after sending the player's own marks.

#### Scenario: Another player drove meanwhile

- **WHEN** another player lays marks while this player is driving, and this player restarts
- **THEN** the other player's marks appear during the countdown

#### Scenario: The admin cleared the picture meanwhile

- **WHEN** the admin clears the track's tyre marks while this player is driving, and this player
  restarts
- **THEN** the old marks disappear, and only marks laid since the clear show

### Requirement: Clearing during development

The dev menu SHALL be able to clear the shared picture and the leaderboard of a track only on a
server running for development. The deployed server SHALL refuse the dev menu's clear; there only
the admin page can clear a track's tyre marks (see admin-page).

#### Scenario: Clear on the deployed server

- **WHEN** a clear is requested of the deployed server
- **THEN** it is refused and nothing is cleared
