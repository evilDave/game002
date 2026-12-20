# track-maintenance Specification

## Purpose

A track crew keeps tyre marks from hiding the road: marks on tarmac and gravel can grow no darker
than a most, a daily visit fades them, and kerbs mark the corners above the marks.

## Requirements

### Requirement: Marks have a most per surface

A pixel of the shared picture, and of the picture kept in the browser, SHALL never be made darker
by a mark than its surface's most: tarmac 20% opacity and gravel 40% by config, grass with no
most. Where surfaces meet, a pixel's most SHALL be mixed from theirs as the ground's colours are
mixed there. A mark laid on a pixel at its most SHALL change nothing. The game and the server
SHALL apply the most with the same code. The best and record lines SHALL NOT be limited.

#### Scenario: A busy road

- **WHEN** many runs lay sliding marks over the same stretch of tarmac
- **THEN** its pixels' marks reach 20% opacity and no more, and the road shows through

#### Scenario: Grass

- **WHEN** many runs cut across the same grass
- **THEN** their marks build up as before, with no most

#### Scenario: Same in the game and on the server

- **WHEN** the game draws a run's marks live and the server adds the same marks to the same tiles
- **THEN** the pixels are identical

### Requirement: The crew visits every day

Once a day, at 04:00 UK time by config, the server SHALL fade the marks of every track on tarmac
and gravel to the share kept (70%, by config), and bring any pixel above its most down to it.
Grass marks SHALL be left alone. Each visit SHALL make a new version of the tiles it changed, so
the game fetches them as it does other players' marks. A visit SHALL NOT run twice for one visit
time, even if it is retried.

#### Scenario: Overnight

- **WHEN** a stretch of tarmac has marks at 20% opacity in the evening
- **THEN** the next morning they are at 10%, and a player loading the game sees them so

#### Scenario: A retried visit

- **WHEN** the visit is retried after it has already faded the marks
- **THEN** the marks are not faded again

### Requirement: The first visit comes at once

When the server first starts with this change, and the crew has never visited, it SHALL visit at
once, so the marks already on the live track come down to their surfaces' mosts.

#### Scenario: Deploy

- **WHEN** this change is deployed to a server whose road is hidden under marks
- **THEN** within a minute a player loading the game sees the road

### Requirement: The browser's picture catches up

Playing without the server, the game SHALL apply the same mosts, and when it loads SHALL run the
visits missed since the last one in that browser, at most 8, then save the picture. With no last
visit kept it SHALL run one.

#### Scenario: Three days away

- **WHEN** a player returns to the GitHub Pages copy after three days
- **THEN** the road and gravel marks are faded by three visits before the first race

### Requirement: Kerbs at the corners

Kerbs of red and white stripes SHALL be painted along both edges of the road where it bends on a
radius of 40 m or tighter, running on 3 m past each end, muted rather than full contrast, and
fading out where the road turns to gravel. They SHALL show above all tyre marks of the shared
picture and under the best and record lines. Their colours, opacity, width, stripe length, radius
and run-on SHALL be in config, and all but the colours tunable from the dev menu.

#### Scenario: Busy corner

- **WHEN** a corner is covered in marks
- **THEN** its kerbs show as brightly as on a clean road

#### Scenario: Straight

- **WHEN** the road runs straight or bends gently
- **THEN** no kerbs are painted along it

#### Scenario: Gravel stretch

- **WHEN** the road crosses gravel ground
- **THEN** no kerbs are painted along it

### Requirement: Running the crew from the dev menu

The dev menu SHALL have a "Run the crew now" button that runs one visit: on a records server
running for development, or on the browser's picture without a server. The deployed server SHALL
refuse it. The mosts and the shares kept SHALL be tunable from the dev menu, applying to marks
drawn in that browser.

#### Scenario: Deployed server

- **WHEN** a visit is asked of the deployed server
- **THEN** it is refused and nothing changes

#### Scenario: Local server

- **WHEN** the owner presses "Run the crew now" on `npm start`
- **THEN** the road and gravel marks fade by one visit, without restarting the race
