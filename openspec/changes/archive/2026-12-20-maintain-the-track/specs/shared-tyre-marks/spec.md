## MODIFIED Requirements

### Requirement: Every run's marks are shared

The marks of every run, finished or not, by every player SHALL be added to one shared picture per
track kept by the server. Marks SHALL never be taken out of it, except by clearing it during
development, and except that the track crew fades marks on tarmac and gravel and keeps each
pixel within its surface's most (see `track-maintenance`). The picture SHALL NOT record which
player or run laid which mark.

#### Scenario: Unfinished run

- **WHEN** a player drives part of a track and restarts
- **THEN** the marks they laid are added to the shared picture

#### Scenario: Two players

- **WHEN** two players drive the same track
- **THEN** the shared picture holds both players' marks
