import type { Vec2 } from '../rules/geometry';

/** What the camera shows: the ground at the screen's centre, which way is up, and how far it reaches. */
export interface CameraView {
  centre: Vec2;
  /** Direction that points up the screen, radians anticlockwise from east. */
  heading: number;
  /** Ground from the centre to the left or right edge, metres. */
  halfWidthM: number;
  /** Ground from the centre to the top or bottom edge, metres. */
  halfHeightM: number;
}

export interface ArrowPlacement {
  /** Position on screen, pixels from the left and from the top. */
  x: number;
  y: number;
  /** Direction the arrow points, radians clockwise from straight up. */
  angle: number;
}

/**
 * Where to put an arrow at the screen's edge pointing towards a target that is off screen, or
 * null when the target is on screen.
 */
export function edgeArrow(
  target: Vec2,
  view: CameraView,
  screenWidth: number,
  screenHeight: number,
  marginPx: number,
): ArrowPlacement | null {
  const dx = target.x - view.centre.x;
  const dy = target.y - view.centre.y;
  const cos = Math.cos(view.heading);
  const sin = Math.sin(view.heading);
  const up = dx * cos + dy * sin;
  const right = dx * sin - dy * cos;
  if (Math.abs(right) <= view.halfWidthM && Math.abs(up) <= view.halfHeightM) return null;

  const pixelsPerMetre = screenWidth / (2 * view.halfWidthM);
  const vx = right * pixelsPerMetre;
  const vy = -up * pixelsPerMetre;
  const reachX = Math.max(0, screenWidth / 2 - marginPx);
  const reachY = Math.max(0, screenHeight / 2 - marginPx);
  const t = Math.min(
    vx === 0 ? Infinity : reachX / Math.abs(vx),
    vy === 0 ? Infinity : reachY / Math.abs(vy),
  );
  return {
    x: screenWidth / 2 + vx * t,
    y: screenHeight / 2 + vy * t,
    angle: Math.atan2(vx, -vy),
  };
}
