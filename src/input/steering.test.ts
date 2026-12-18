import { describe, expect, it } from 'vitest';
import { CONTROLS_CONFIG } from '../config/controls';
import { Steering } from './steering';

const c = CONTROLS_CONFIG;

describe('Steering', () => {
  it('turns left when the mouse moves left, and holds there when it stops', () => {
    const steering = new Steering();
    steering.mouseMoved(-35);
    expect(steering.value).toBeCloseTo(35 * c.mouseSteerPerPx);
    steering.keys(false, false, 1);
    expect(steering.value).toBeCloseTo(35 * c.mouseSteerPerPx);
  });

  it('centres the mouse steering on a click', () => {
    const steering = new Steering();
    steering.mouseMoved(-100);
    steering.centreMouse();
    expect(steering.value).toBe(0);
  });

  it('ignores the first mouse move after the pointer is captured, which can jump', () => {
    const steering = new Steering();
    steering.mouseCaptured();
    steering.mouseMoved(-900);
    expect(steering.value).toBe(0);
    steering.mouseMoved(-35);
    expect(steering.value).toBeCloseTo(35 * c.mouseSteerPerPx);
  });

  it('returns the arrow keys’ steering to straight over time once released', () => {
    const steering = new Steering();
    steering.keys(true, false, 0.1);
    expect(steering.value).toBeCloseTo(0.1 * c.keySteerRatePerS);
    steering.keys(false, false, 1);
    expect(steering.value).toBe(0);
  });

  it('steers by how far a thumb is dragged from where it went down, and centres when lifted', () => {
    const steering = new Steering();
    steering.thumbDown(200);
    steering.thumbMoved(165);
    expect(steering.thumb).toBeCloseTo(35 / c.touchSteerRangePx);
    expect(steering.value).toBeCloseTo(35 / c.touchSteerRangePx);
    steering.thumbUp();
    expect(steering.value).toBe(0);
  });

  describe('at the start of a run', () => {
    it('is straight after the mouse turned it in the run before', () => {
      const steering = new Steering();
      steering.mouseMoved(-120);
      steering.startRun();
      expect(steering.value).toBe(0);
    });

    it('is straight after an arrow key turned it, and an arrow still held steers again', () => {
      const steering = new Steering();
      steering.keys(true, false, 1);
      steering.startRun();
      expect(steering.value).toBe(0);
      steering.keys(true, false, 0.1);
      expect(steering.value).toBeCloseTo(0.1 * c.keySteerRatePerS);
    });

    it('is straight with a thumb still down, which then steers from where it is', () => {
      const steering = new Steering();
      steering.thumbDown(200);
      steering.thumbMoved(150);
      steering.startRun();
      expect(steering.value).toBe(0);
      expect(steering.thumb).toBeCloseTo(0);
      steering.thumbMoved(115);
      expect(steering.value).toBeCloseTo(35 / c.touchSteerRangePx);
    });
  });
});
