# game002 design

The living design document for the game. It records what the game is, the decisions we have made
and why, and the questions still open. Update it whenever a decision is made or changed, so later
work does not contradict earlier choices.

## Vision

A top-down rally time trial where every run you have ever driven stays on the ground as tyre
marks, and your best line shows apart from the rest.

Each stage runs from a start to a finish over tarmac, gravel and grass. The car must pass between
the gate posts in order, but is otherwise free to go where it likes: cutting across the grass is
allowed if it is quicker. The aim is the best time. Every run's tyre marks stay on the ground, so
over many runs the player sees the lines they have tried, with their best run's line drawn on top
in its own colour.

## Background

Rally stages are point-to-point time trials, one car at a time, on mixed surfaces. Grip differs a
lot between tarmac, gravel and grass, so choosing where to brake, turn and slide is most of the
skill. Top-down racers commonly use a camera that turns with the car or one that stays north-up.
Ghost cars that replay a best lap are common in time trials; here the record of past runs is the
tyre marks instead.

## Decisions

When play-testing changes a decision, say what was tried before and why it changed.

| #   | Decision                                                                                                                                                                                                      | Why                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | Babylon.js, Vite, TypeScript; hosted on GitHub Pages.                                                                                                                                                         | The method's default stack. A server for shared records is expected later.                  |
| 2   | Desktop, phones and tablets from the start.                                                                                                                                                                   | Owner's choice. Touch controls are still to be designed (see open questions).               |
| 3   | The camera looks straight down (orthographic), follows the car and turns with it, so the car always points up the screen. It looks a little ahead and zooms out a little with speed.                          | Owner chose a camera that turns with the car.                                               |
| 4   | Low-poly 3D seen from above: a simple car, gate posts, and the ground painted into a texture.                                                                                                                 | Simple to build and fast on phones.                                                         |
| 5   | Three surfaces with their own grip and rolling resistance: tarmac road, gravel (road shoulders, open gravel ground and gravel stretches of road) and grass. Off the road is slower but allowed.               | Rally feel with free choice of line.                                                        |
| 6   | No solid obstacles for now; the map's edge is a wall.                                                                                                                                                         | Start simple.                                                                               |
| 7   | Gates are pairs of posts passed in order. A missed gate must be gone back for: the finish only counts once every gate before it is cleared.                                                                   | Owner's choice over a time penalty.                                                         |
| 8   | Tyre marks are laid all the time from all four wheels: faint while rolling, darker when sliding, coloured by surface.                                                                                         | Shows every line driven, with the slides standing out.                                      |
| 9   | Every attempt's marks, finished or not, go onto one shared picture of all runs. They are not kept apart.                                                                                                      | Owner: the total of all runs need not be separable.                                         |
| 10  | The best run's marks are kept as their own list of segments, up to the finish line, and drawn on top in amber. The all-runs picture includes the best run too, under the amber.                               | They must be redrawn in their own colour, and replaced when a run beats them.               |
| 11  | Start from a standstill on the start line, after a 3, 2, 1 countdown: three short beeps and a long, higher one for go. The clock starts on go. R (or Enter) restarts.                                         | Owner chose the countdown.                                                                  |
| 12  | After the finish the car stops itself with the handbrake.                                                                                                                                                     | Keeps the end of a run simple.                                                              |
| 13  | Records (the all-runs picture as image tiles, and the best run) are kept in the browser's IndexedDB, behind a `RecordStore` interface so a server can take over. The dev menu can clear them.                 | Survives reloads; the interface leaves room for sharing records between players.            |
| 14  | Controls: X accelerates, Z brakes and, held after stopping, reverses. The arrow keys or the mouse steer. The mouse works like a wheel that stays where it is put; a click centres it. Space is the handbrake. | Owner's choice. The mouse steering is to be tuned in play.                                  |
| 15  | Tracks are text grids: letters mark the points the road passes through in order (uppercase ones are gates), `:` is gravel ground. The road is a smooth curve through the points.                              | The method's text levels, with a smooth road. A generator will later write the same format. |
| 16  | The HUD shows the current time, the best time and gates cleared, plus a small bar showing the steering position.                                                                                              | Owner's choice; the steering bar helps while tuning the mouse steering.                     |

## Milestones

Each milestone is small and playable.

1. **One hand-made stage.** Drive the first stage against the clock, with gates, tyre marks from
   every run, the best run's line in amber, and the best time, all kept across reloads.

## Later

- Procedurally generated stages, written in the same text format and built from a seed.
- Shared records through a server: best times and tyre-mark pictures, perhaps for several players.
- Engine and tyre sounds.

## Open questions

- Touch controls for phones and tablets.
- How to find the next gate when it is off screen (an arrow at the screen's edge, for example).
