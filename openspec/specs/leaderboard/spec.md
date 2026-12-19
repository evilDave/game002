# leaderboard Specification

## Purpose

Keeps every player's best time on each track so players can compare themselves, see the record and
who holds it, and see the record's line on the ground beside their own best line.

## Requirements

### Requirement: Best time per player and track

The server SHALL keep, for each track and player, that player's best finished time and the line
their car's wheels laid on that run up to the finish. A finished time SHALL replace the kept one
only when it is faster.

#### Scenario: First finish on a track

- **WHEN** a player finishes a track for the first time
- **THEN** the server keeps that time and line as the player's best

#### Scenario: Slower finish

- **WHEN** a player finishes slower than their kept best
- **THEN** the kept best time and line stay as they were

#### Scenario: Faster finish

- **WHEN** a player finishes faster than their kept best
- **THEN** the new time and line replace the old ones

### Requirement: Implausible times refused

The server SHALL refuse a finished time that is not a finite number, is shorter than the track's
minimum plausible time, or is longer than one hour, and a line with points outside the track's
map.

#### Scenario: Time too short

- **WHEN** a run is sent with a time shorter than the track's minimum plausible time
- **THEN** the server refuses it and the leaderboard does not change

### Requirement: Leaderboard shown

The foyer SHALL show the track's top 10 best times with their players' names, fastest first,
and the player's own place and time when they have one. The finish message SHALL show the
player's place. The
player's own entry SHALL be marked as theirs. Equal times SHALL rank by who set the time first.

#### Scenario: Player outside the top 10

- **WHEN** a player whose best is twelfth looks at the leaderboard
- **THEN** it shows the top 10 and, below them, "12" with the player's time, marked as theirs

#### Scenario: No times yet

- **WHEN** nobody has finished the track
- **THEN** the leaderboard says there are no times yet

### Requirement: Hidden and banned players left off

A player the admin has hidden or banned SHALL be left off every other player's leaderboard, and
their best SHALL never be the record nor give the record line. A hidden player SHALL still see
their own time, line and place, counted among the players others see.

#### Scenario: Fastest player hidden

- **WHEN** the admin hides the player with the fastest time
- **THEN** others see the second fastest as the record, with its line, and the hidden player sees
  their own time in first place below the top 10

### Requirement: Record in the timing panel

While driving, the timing panel SHALL show the track's record time and the name of the player who
holds it, alongside the player's own best time.

#### Scenario: Someone else holds the record

- **WHEN** another player holds the record
- **THEN** the timing panel shows the record's time and that player's name

### Requirement: Leaderboard updated after a finish

After a finish, the leaderboard and the record SHALL be fetched again, so a new record or a new
place shows on the finish screen.

#### Scenario: Player sets the record

- **WHEN** a player finishes faster than the record
- **THEN** the finish screen's leaderboard shows them first and the timing panel shows them as the
  record holder

### Requirement: Record line drawn

When another player holds the record, the game SHALL draw the record run's line on the ground in
its own colour, apart from the player's own best line (amber) and the shared tyre marks. When the
player holds the record, only their own best line SHALL be drawn.

#### Scenario: Someone else holds the record

- **WHEN** another player holds the record and the player has a best of their own
- **THEN** both lines are drawn, each in its own colour, on top of the shared tyre marks

#### Scenario: The player holds the record

- **WHEN** the player holds the record
- **THEN** only the amber line is drawn
