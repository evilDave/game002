# dev-menu-access Specification

## Purpose

Keeps the dev menu's tuning off the shared leaderboard: on the Cloudflare copy only the owner can
open it, and a tuned car's finish never counts as a best.

## Requirements

### Requirement: Dev menu behind the admin password on Cloudflare

On the Cloudflare copy, the dev menu SHALL open only for a browser with a live admin session.
Typing `dev` without one SHALL ask for the admin password; a right one SHALL start the session, as
signing in on the admin page does, and open the menu. On the GitHub Pages copy and under
`npm start`, the dev menu SHALL open with no password. A build that does not say where it is
deployed SHALL have no dev menu.

#### Scenario: Signed in on the admin page

- **WHEN** the owner, signed in on the admin page, types `dev` in the game
- **THEN** the dev menu opens without asking for the password

#### Scenario: Not signed in

- **WHEN** someone on the Cloudflare copy types `dev` with no session
- **THEN** the game asks for the admin password, and opens the menu only if it is right

#### Scenario: GitHub Pages

- **WHEN** someone types `dev` on the GitHub Pages copy
- **THEN** the dev menu opens, as it always has

### Requirement: Kept dev settings need a session

On the Cloudflare copy, dev settings kept in the browser SHALL be applied only once the browser's
admin session is confirmed.

#### Scenario: Session ran out

- **WHEN** a browser with kept dev settings loads the Cloudflare copy after its session has
  ended
- **THEN** the car drives with its standard settings

### Requirement: A tuned car sets no best

While any car or surface setting differs from its config value, a finish SHALL NOT count as a
best: no time or line is sent to the leaderboard or kept in the browser, and the finish message
SHALL say why. The run's tyre marks SHALL still be kept, and its log SHALL say the car was tuned.

#### Scenario: Faster with more power

- **WHEN** a dev raises the engine power and finishes faster than their best
- **THEN** their best time and amber line stay as they were, the leaderboard is unchanged, and the
  finish message says a tuned car's time is not kept

#### Scenario: Camera changed only

- **WHEN** only a camera or controls setting is changed and the player finishes faster than their
  best
- **THEN** the finish counts as a best as usual
