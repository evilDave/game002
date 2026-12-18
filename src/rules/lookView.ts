/**
 * The foyer's view of the stage: looking straight down, opening on the race's start-line view
 * (its home), and panned and zoomed out from there by the player within limits. Plain numbers in,
 * a new view out.
 */

/** Where the view looks, which way is up and how much ground it shows. */
export interface LookView {
  /** The ground at the screen's centre, metres east and north. */
  x: number;
  y: number;
  /** Ground shown across the screen's shorter side, metres. */
  viewShortSideM: number;
  /** The direction up the screen, radians anticlockwise from east. */
  heading: number;
}

export interface LookLimits {
  /** The view the foyer opens on: the closest it zooms, and always allowed where it is. */
  home: LookView;
  /** Ground beyond the stage's edges that may still be shown, metres. */
  stageMarginM: number;
}

export interface Stage {
  widthM: number;
  heightM: number;
}

/** The screen's size, CSS pixels. */
export interface Screen {
  widthPx: number;
  heightPx: number;
}

/** A point on the screen, CSS pixels right of and below its centre. */
export interface ScreenOffset {
  xPx: number;
  yPx: number;
}

/** A box in the view's own frame: metres along the screen's right (u) and up (v). */
interface Box {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

/** Keeps the zoom between home and the whole stage, and the view within the stage and home. */
export function clampLook(
  view: LookView,
  stage: Stage,
  screen: Screen,
  limits: LookLimits,
): LookView {
  const heading = limits.home.heading;
  const stageBox = boxOfStage(stage, heading, limits.stageMarginM);
  const shortPx = shortSide(screen);
  const fitStage = Math.max(
    ((stageBox.maxU - stageBox.minU) * shortPx) / Math.max(1, screen.widthPx),
    ((stageBox.maxV - stageBox.minV) * shortPx) / Math.max(1, screen.heightPx),
  );
  const closest = limits.home.viewShortSideM;
  const viewShortSideM = Math.min(
    Math.max(closest, fitStage),
    Math.max(closest, view.viewShortSideM),
  );
  // The view may go wherever the stage and its margin are, and wherever home shows.
  const allowed = union(stageBox, boxOfView(limits.home, screen));
  const perPx = viewShortSideM / shortPx;
  const halfU = (screen.widthPx * perPx) / 2;
  const halfV = (screen.heightPx * perPx) / 2;
  const along = (centre: number, half: number, low: number, high: number, middle: number) =>
    low + half > high - half ? middle : Math.min(high - half, Math.max(low + half, centre));
  const { u, v } = toFrame(view.x, view.y, heading);
  const clampedU = along(u, halfU, allowed.minU, allowed.maxU, (stageBox.minU + stageBox.maxU) / 2);
  const clampedV = along(v, halfV, allowed.minV, allowed.maxV, (stageBox.minV + stageBox.maxV) / 2);
  return { ...fromFrame(clampedU, clampedV, heading), viewShortSideM, heading };
}

/** Moves the ground with a pointer dragged right by `dxPx` and down by `dyPx`. */
export function panLook(
  view: LookView,
  dxPx: number,
  dyPx: number,
  stage: Stage,
  screen: Screen,
  limits: LookLimits,
): LookView {
  const perPx = view.viewShortSideM / shortSide(screen);
  const { u, v } = toFrame(view.x, view.y, view.heading);
  // The ground follows the pointer, so the view moves the other way; screen down is down v.
  const moved = fromFrame(u - dxPx * perPx, v + dyPx * perPx, view.heading);
  return clampLook({ ...view, ...moved }, stage, screen, limits);
}

/** Scales the ground shown by `factor` (below 1 zooms in), keeping the ground at `anchor` still. */
export function zoomLook(
  view: LookView,
  factor: number,
  anchor: ScreenOffset,
  stage: Stage,
  screen: Screen,
  limits: LookLimits,
): LookView {
  const shortPx = shortSide(screen);
  const scaled = clampLook(
    { ...view, viewShortSideM: view.viewShortSideM * factor },
    stage,
    screen,
    limits,
  ).viewShortSideM;
  const before = view.viewShortSideM / shortPx;
  const after = scaled / shortPx;
  const { u, v } = toFrame(view.x, view.y, view.heading);
  const groundU = u + anchor.xPx * before;
  const groundV = v - anchor.yPx * before;
  const centre = fromFrame(
    groundU - anchor.xPx * after,
    groundV + anchor.yPx * after,
    view.heading,
  );
  return clampLook({ ...view, ...centre, viewShortSideM: scaled }, stage, screen, limits);
}

/** A ground point in the view's frame, with `heading` up the screen. */
function toFrame(x: number, y: number, heading: number): { u: number; v: number } {
  const upX = Math.cos(heading);
  const upY = Math.sin(heading);
  // Right is up turned a quarter clockwise.
  return { u: x * upY - y * upX, v: x * upX + y * upY };
}

function fromFrame(u: number, v: number, heading: number): { x: number; y: number } {
  const upX = Math.cos(heading);
  const upY = Math.sin(heading);
  return { x: u * upY + v * upX, y: -u * upX + v * upY };
}

/** The stage and its margin, as a box in the view's frame around its turned corners. */
function boxOfStage(stage: Stage, heading: number, marginM: number): Box {
  const corners = [
    toFrame(0, 0, heading),
    toFrame(stage.widthM, 0, heading),
    toFrame(0, stage.heightM, heading),
    toFrame(stage.widthM, stage.heightM, heading),
  ];
  const us = corners.map((c) => c.u);
  const vs = corners.map((c) => c.v);
  return {
    minU: Math.min(...us) - marginM,
    maxU: Math.max(...us) + marginM,
    minV: Math.min(...vs) - marginM,
    maxV: Math.max(...vs) + marginM,
  };
}

/** What a view shows, as a box in its own frame. */
function boxOfView(view: LookView, screen: Screen): Box {
  const perPx = view.viewShortSideM / shortSide(screen);
  const { u, v } = toFrame(view.x, view.y, view.heading);
  const halfU = (screen.widthPx * perPx) / 2;
  const halfV = (screen.heightPx * perPx) / 2;
  return { minU: u - halfU, maxU: u + halfU, minV: v - halfV, maxV: v + halfV };
}

function union(a: Box, b: Box): Box {
  return {
    minU: Math.min(a.minU, b.minU),
    maxU: Math.max(a.maxU, b.maxU),
    minV: Math.min(a.minV, b.minV),
    maxV: Math.max(a.maxV, b.maxV),
  };
}

function shortSide(screen: Screen): number {
  return Math.max(1, Math.min(screen.widthPx, screen.heightPx));
}
