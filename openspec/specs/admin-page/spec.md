# admin-page Specification

## Purpose

Shows the owner, behind a password, everything the records server knows about players, runs
and the leaderboards, and lets them look after the records.

## Requirements

### Requirement: Password sign-in

The admin page SHALL be at `/admin` on every copy, where an admin signs in, and SHALL ask for a
password. It SHALL have a "Back to game" button, going to the game's own address. The game links
to it only from the foyer's Admin button, for an admin already signed in.

Where the game has its records server (`npm start` and the Cloudflare copy), the server SHALL check
the password against the Worker secret `ADMIN_PASSWORD` in constant time (`admin` under
`npm start`). A right password SHALL start a session kept in an `HttpOnly` cookie that lasts 30
days and is renewed whenever it is used, so it outlasts the browser being closed, until the admin
signs out. On Cloudflare the cookie SHALL be `Secure`. The local server's cookie SHALL NOT be
`Secure`, so a browser keeps it over plain `http` (a phone on the tailnet), and SHALL carry the
local server's port in its name, so each checkout keeps its own sign-in. When the secret is not
set, every sign-in SHALL be refused.

The GitHub Pages copy has no server: its page SHALL check the password in the browser against a
salted hash its build makes from the secret `PAGES_ADMIN_PASSWORD`, keep the sign-in in the browser
until "Sign out", and, signed in, show only that it is signed in. A new password SHALL end every
earlier sign-in. Built without the secret, it SHALL refuse every sign-in.

#### Scenario: Right password

- **WHEN** the owner gives the right password
- **THEN** the page shows the admin tables, and stays signed in on reload and after the browser
  is closed and opened again

#### Scenario: Over Tailscale

- **WHEN** the owner signs in to a local copy from a phone through the tailnet, over plain `http`
- **THEN** they stay signed in, as on `localhost`

#### Scenario: GitHub Pages

- **WHEN** the owner gives the Pages copy's password on its admin page
- **THEN** the page says they are signed in, and the game's foyer shows Dev and Admin

#### Scenario: Password not set

- **WHEN** someone signs in on a server with no `ADMIN_PASSWORD`
- **THEN** the server refuses, saying admin is not set up

#### Scenario: Sign out

- **WHEN** the owner signs out
- **THEN** the session ends on the server, and the page asks for the password again

### Requirement: Wrong passwords slowed

Each wrong password SHALL be answered after a delay of one second. After 5 wrong passwords from
one IP address within 15 minutes, the server SHALL refuse that address's sign-ins without
checking them until 15 minutes after its latest wrong try.

#### Scenario: Sixth try

- **WHEN** an address gives a sixth password within 15 minutes of five wrong ones
- **THEN** the server refuses it as too many tries, even if it is right

### Requirement: Admin routes need a session

Every admin request other than signing in, signing out and asking whether signed in SHALL be
refused without a live session.

#### Scenario: No cookie

- **WHEN** a request for the admin overview has no session cookie
- **THEN** the server answers 401 and no data

#### Scenario: Expired session

- **WHEN** a session was last used more than 30 days ago
- **THEN** the server refuses it and forgets it

### Requirement: Counts and tracks shown

Once signed in, the page SHALL show counts at the top (players; players seen today
and in the last 7 days; playing now; runs and finishes in total and today) and one row per track
(its version, players with a best, the record and its holder, its tyre-mark tiles).

#### Scenario: A new player

- **WHEN** a new player loads the game and the owner refreshes the page
- **THEN** the count of players and of players seen today each go up by one

### Requirement: Players, runs and leaderboards shown

Once signed in, the page SHALL show: the players, last seen first, with their name, a
short prefix of their key's hash, their last seen beside them, first seen, visits, last IP address, country and city,
last track, runs and finishes; who is playing now and on which track; the latest 200 runs, newest
first; and each track's leaderboard.

#### Scenario: Owner looks after a race

- **WHEN** a player has just finished a run and the owner refreshes the page
- **THEN** the run is at the top of the runs, the player shows as playing now, and their time is
  on the track's leaderboard if it is their best

### Requirement: Admin actions

Once signed in, the page SHALL let the admin remove a player's best on a track, rename a player,
hide or show a player, ban or unban a player, delete a player, join a duplicate player to their main
player, and clear a track's tyre marks.
Each SHALL be a server request refused without a live session, naming a player by the short id
the page shows; an id matching no player, or more than one, SHALL be refused. The server SHALL
change the records; the page only asks it to.

#### Scenario: Action without a session

- **WHEN** an admin action is requested with no live session
- **THEN** the server answers 401 and nothing changes

#### Scenario: Remove the record

- **WHEN** the admin removes the record holder's best
- **THEN** the next fastest player holds the record, with their line, and the removed player has
  no time on the track until they finish again

#### Scenario: Delete a player

- **WHEN** the admin deletes a player
- **THEN** their name, bests and lines, run log and visits are gone, their tyre marks stay, and if
  their browser comes back they start as a new player with a suggested name

#### Scenario: Clear tyre marks

- **WHEN** the admin clears a track's tyre marks
- **THEN** its picture is empty, its bests and lines stay, and a game holding the old picture
  wipes it at its next restart

### Requirement: Duplicate players joined

A player whose browser lost its key comes back as a new player. The page SHALL let the admin join
such duplicates to the player they really are, starting from that main player, usually the one last
seen: each player's row SHALL have a "Join others…" button that lists the other players, those of
the main player's name (ignoring case) first and then last seen first, with their name, short id,
last seen, first seen, runs, bests, where from and standing, each with a box to tick. Once any are
ticked the page SHALL show, before the join is confirmed, the main player's line on each track's
leaderboard afterwards (its place among the others shown, time, when set, whose time it was, and the
times set aside), and say that the duplicates' runs and visits join the main player's and, for any
duplicate hidden or banned, that the main player keeps its own standing. Every ticked player SHALL
be joined in one request, done whole or refused whole.

The server SHALL then:

- keep the main player's name and standing;
- keep, on each track, the fastest of their bests with its line, splits and date (the earliest set
  of equal times, the main player's if still equal), setting the others aside with the admin log,
  as a removed best is;
- move the duplicates' runs to the main player, add their visits and refusals to the main
  player's, and keep the earliest first seen and the latest last seen with its address, place and
  track;
- forget the duplicates, so they leave the players list;
- make each duplicate's key, and every key already joined to a duplicate, play as the main player;
- keep one admin log entry for the join, under the main player, naming the players joined.

A player SHALL NOT be joined to itself, nor named twice in one join. A join is final.

#### Scenario: Old and new player of one person

- **WHEN** the admin opens "Join others…" on "dkc" and ticks "DKC", where DKC's best on a track
  is 39.8 s and dkc's 41.2 s
- **THEN** before joining, the page shows dkc at 39.8 s on that track with 41.2 s set aside; once
  joined, dkc holds 39.8 s with DKC's line, dkc's 41.2 s is kept with the admin log, DKC's runs
  show under dkc, and DKC is no longer in the players list

#### Scenario: Several duplicates at once

- **WHEN** the admin ticks two duplicates of the main player, each with a best on a track
- **THEN** both are joined in one go, and the fastest of the three bests is the main player's

#### Scenario: Chain of joins

- **WHEN** A has been joined to B, and B is then joined to C
- **THEN** a browser with A's key or B's key plays as C

#### Scenario: Joined to itself

- **WHEN** a join names the main player among the players to join
- **THEN** the server refuses it and nothing changes

### Requirement: Banned players refused

The server SHALL refuse every request carrying a banned player's key, counting each refusal and
keeping when and where it came from, which the page SHALL show. A banned player's times SHALL be
left off the leaderboards as a hidden player's are.

#### Scenario: Banned player loads the game

- **WHEN** a banned player loads the game
- **THEN** the server refuses them, the game plays on with records kept in the browser, and the
  admin page shows one more refusal for them

### Requirement: Confirmed and logged

Each admin action SHALL be confirmed in the page first, naming what it changes, and SHALL be kept
in an admin log the page shows, newest first: when, what was done to which player or track, and
the admin's address. There SHALL be no undo, but a best removed, by removing it or deleting its
player, or set aside by a join, SHALL be kept with the log, time and line, so it could be put back
by hand.

#### Scenario: Cancelled

- **WHEN** the admin asks to ban a player and cancels the confirmation
- **THEN** nothing is sent to the server and nothing changes
