# player-identity Specification

## Purpose

Lets players appear on the shared leaderboard under a name of their choosing without signing in,
and keeps one player's records together across their visits from the same browser.

## Requirements

### Requirement: Anonymous player key

The game SHALL make a random secret player key the first time it runs in a browser and keep it
in that browser. Every record the game sends to the server SHALL carry this key. The server SHALL
never return a player's key to anyone, nor show it on screen.

#### Scenario: First visit

- **WHEN** the game starts in a browser that has no player key
- **THEN** it makes a new random key and keeps it for later visits

#### Scenario: Later visit

- **WHEN** the game starts in a browser that already has a player key
- **THEN** it uses the same key, so the player's best times and name are still theirs

#### Scenario: Browser data cleared

- **WHEN** the player clears the browser's data and plays again
- **THEN** the game makes a new key and the player starts as a new player

### Requirement: Joined keys play as the main player

The server SHALL take every request whose key belongs to a player the admin joined to another
(admin-page: Duplicate players joined) as from that main player, following any chain of joins: its
runs and finishes count towards the main player's bests and runs, it is answered with the main
player's name, best, place and recent runs, and a rename from it renames the main player. Nothing
SHALL change in the browser, and no key SHALL be sent to it.

#### Scenario: Old browser after a join

- **WHEN** the admin has joined DKC to dkc, and a browser with DKC's key loads the game and finishes
  a run
- **THEN** it is shown as dkc, with dkc's best, and the run counts as dkc's

#### Scenario: Rename from a joined browser

- **WHEN** a browser with a joined key changes the name
- **THEN** the main player's name changes, for every browser of theirs and on every leaderboard

### Requirement: Name asked after the first finish

After a player's first finished run, the game SHALL ask for a name, with a suggested name such as
"Driver 4821" already filled in. The player SHALL be able to accept, change or skip it. A skipped
name SHALL leave the suggested name in use.

#### Scenario: First finish

- **WHEN** a player with no chosen name finishes a run
- **THEN** the finish screen asks for a name, filled in with a suggested name

#### Scenario: Skipped

- **WHEN** the player skips the name
- **THEN** the suggested name is shown for them on the leaderboard, and the game does not ask again

### Requirement: Name changed at any time

The foyer SHALL offer a way to change the player's name. A new
name SHALL show on every leaderboard entry of that player, on every track.

#### Scenario: Rename

- **WHEN** a player on the leaderboard changes their name
- **THEN** the leaderboard shows the new name for all their times, for every player who looks

### Requirement: Names kept plain

The server SHALL accept a name only after trimming it and collapsing runs of spaces, and only if
it then has 1 to 20 characters with no control characters. Names need not be unique.

#### Scenario: Name with extra spaces

- **WHEN** a player sends "Fast Dave" with spaces before it, after it and doubled between the words
- **THEN** the name is kept as "Fast Dave"

#### Scenario: Name too long or empty

- **WHEN** a player sends a name that is empty, or longer than 20 characters after trimming
- **THEN** the server refuses it and the player's name stays as it was

### Requirement: Typing a name does not drive the car

While the player is typing a name, key presses SHALL go to the name only and SHALL NOT steer,
accelerate, brake or restart.

#### Scenario: Typing X and Z

- **WHEN** the player types a name containing "x", "z" or "r"
- **THEN** the car does not accelerate, brake or restart
