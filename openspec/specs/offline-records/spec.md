# offline-records Specification

## Purpose

Keeps the game playable, with records kept in the browser, wherever the shared records server
cannot be reached, such as the GitHub Pages copy or a phone with no connection.

## Requirements

### Requirement: Playable without the server

When the server cannot be reached as the game starts, the game SHALL keep its records in the
browser as it did before sharing: the picture of every run on that device, the player's best time
and best line. It SHALL NOT show a leaderboard, record or name controls, and SHALL NOT show an
error that stops play.

#### Scenario: GitHub Pages copy

- **WHEN** the game is opened from GitHub Pages, where there is no server
- **THEN** it plays as before, with tyre marks and the best time kept in the browser

#### Scenario: Server goes away mid-visit

- **WHEN** the server stops answering after the game has started with it
- **THEN** play carries on; marks and times not yet sent are kept for the rest of the visit and
  sent if the server answers again

### Requirement: Browser best sent once

When the game first reaches the server from a browser that kept a best time while playing
without it, it SHALL send that best time and line as the player's best on that track, once.

#### Scenario: Owner's earlier best

- **WHEN** a browser with a best of 1:02.96 kept before sharing first reaches the server
- **THEN** the leaderboard shows 1:02.96 for that player, and it is not sent again on later visits
