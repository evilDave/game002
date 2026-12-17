import { describe, expect, it } from 'vitest';
import { edgeArrow, type CameraView } from './edgeArrow';

// Looking east: east is up the screen and north is to the left. 100 m by 50 m on 1000 × 500 px.
const view: CameraView = { centre: { x: 0, y: 0 }, heading: 0, halfWidthM: 50, halfHeightM: 25 };
const place = (x: number, y: number) => edgeArrow({ x, y }, view, 1000, 500, 20);

describe('edgeArrow', () => {
  it('shows nothing when the target is on screen', () => {
    expect(place(20, 40)).toBeNull();
  });

  it('points up from the top edge to a target far ahead', () => {
    const arrow = place(500, 0)!;
    expect(arrow.x).toBeCloseTo(500);
    expect(arrow.y).toBeCloseTo(20);
    expect(arrow.angle).toBeCloseTo(0);
  });

  it('points left from the left edge to a target to the north when facing east', () => {
    const arrow = place(0, 300)!;
    expect(arrow.x).toBeCloseTo(20);
    expect(arrow.y).toBeCloseTo(250);
    expect(arrow.angle).toBeCloseTo(-Math.PI / 2);
  });

  it('points down from the bottom edge to a target behind', () => {
    const arrow = place(-500, 0)!;
    expect(arrow.y).toBeCloseTo(480);
    expect(Math.abs(arrow.angle)).toBeCloseTo(Math.PI);
  });

  it('meets the nearer edge for a target off at an angle', () => {
    const arrow = place(100, -100)!;
    // Up 100 m and right 100 m: the top edge (25 m away) is reached before the right edge.
    expect(arrow.y).toBeCloseTo(20);
    expect(arrow.x).toBeCloseTo(500 + 230);
    expect(arrow.angle).toBeCloseTo(Math.PI / 4);
  });

  it('turns with the camera', () => {
    const north = edgeArrow({ x: 0, y: 300 }, { ...view, heading: Math.PI / 2 }, 1000, 500, 20)!;
    expect(north.angle).toBeCloseTo(0);
    expect(north.y).toBeCloseTo(20);
  });
});
