# admin-page Specification

## Purpose

Shows the owner, behind a password, everything the records server knows about players, runs
and the leaderboards, read only.

## Requirements

### Requirement: Password sign-in

The admin page SHALL be at `/admin` on the Cloudflare copy and under `npm start`, linked from
nowhere, and SHALL ask for a password. The server SHALL check the password against the Worker
secret `ADMIN_PASSWORD` in constant time. A right password SHALL start a session kept in an
`HttpOnly`, `Secure` cookie that lasts 30 days and is renewed whenever it is used. When the
secret is not set, every sign-in SHALL be refused. The GitHub Pages copy SHALL have no admin page.

#### Scenario: Right password

- **WHEN** the owner gives the right password
- **THEN** the page shows the admin tables, and stays signed in on reload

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

Once signed in, the page SHALL show, read only, counts at the top (players; players seen today
and in the last 7 days; playing now; runs and finishes in total and today) and one row per track
(its version, players with a best, the record and its holder, its tyre-mark tiles).

#### Scenario: A new player

- **WHEN** a new player loads the game and the owner refreshes the page
- **THEN** the count of players and of players seen today each go up by one

### Requirement: Players, runs and leaderboards shown

Once signed in, the page SHALL show, read only: the players, last seen first, with their name, a
short prefix of their key's hash, first and last seen, visits, last IP address, country and city,
last track, runs and finishes; who is playing now and on which track; the latest 200 runs, newest
first; and each track's leaderboard.

#### Scenario: Owner looks after a race

- **WHEN** a player has just finished a run and the owner refreshes the page
- **THEN** the run is at the top of the runs, the player shows as playing now, and their time is
  on the track's leaderboard if it is their best
