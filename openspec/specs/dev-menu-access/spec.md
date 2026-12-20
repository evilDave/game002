# dev-menu-access Specification

## Purpose

Keeps the dev menu's tuning off the leaderboards: on every copy only a signed-in admin can open
it, and a tuned car's finish never counts as a best.

## Requirements

### Requirement: Dev menu only for a signed-in admin

On every copy, the dev menu SHALL open only for a browser signed in as admin at the admin page:
under `npm start`, on the Cloudflare copy, and on the GitHub Pages copy when it was built with its
password. For such a browser the foyer SHALL show a Dev button, which opens the menu, and an Admin
button, which goes to the admin page; in a race the menu SHALL open from a Dev button at the top
right. Nobody else SHALL see these buttons, and there SHALL be no other way into the menu: typing
`dev` and tapping the title SHALL do nothing. A build that does not say where it is deployed, and a
Pages build without its password, SHALL have no dev menu.

#### Scenario: Signed in on the admin page

- **WHEN** the owner, signed in on the admin page, goes back to the game
- **THEN** the foyer shows Dev and Admin, and Dev opens the dev menu

#### Scenario: Not signed in

- **WHEN** someone with no admin sign-in types `dev` or taps the title five times
- **THEN** nothing happens, and the foyer shows no Dev or Admin button

#### Scenario: Pages built without its password

- **WHEN** the GitHub Pages copy is built without `PAGES_ADMIN_PASSWORD`
- **THEN** its admin page refuses every sign-in, and it has no dev menu

### Requirement: Kept dev settings need a session

Dev settings kept in the browser SHALL be applied only once the browser is confirmed to be signed
in as admin, before the stage is built.

#### Scenario: Signed out

- **WHEN** a browser with kept dev settings loads the game after signing out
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
