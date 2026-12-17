import { Camera } from '@babylonjs/core/Cameras/camera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import { CAMERA_CONFIG } from '../config/camera';
import type { CameraView } from '../hud/edgeArrow';
import type { CarState } from '../rules/car';
import { wrapAngle } from '../rules/geometry';
import { yawFor } from './carView';

/** Looks straight down on the car, turning with it so the car always points up the screen. */
export class FollowCamera {
  private readonly camera: FreeCamera;
  private heading = 0;
  private viewShortSide: number = CAMERA_CONFIG.viewShortSideM;
  /** What the camera shows, as of the last update. */
  readonly view: CameraView = { centre: { x: 0, y: 0 }, heading: 0, halfWidthM: 1, halfHeightM: 1 };

  constructor(
    scene: Scene,
    private readonly engine: Engine,
  ) {
    this.camera = new FreeCamera('camera', new Vector3(0, CAMERA_CONFIG.heightM, 0), scene);
    this.camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    this.camera.rotation.x = Math.PI / 2;
    // Looking straight down, "up" on the screen must come from the camera's turn.
    this.camera.updateUpVectorFromRotation = true;
    this.camera.minZ = 1;
    this.camera.maxZ = CAMERA_CONFIG.heightM * 2;
  }

  /** Jumps straight to the car, with no smoothing. */
  snap(car: CarState): void {
    this.heading = car.heading;
    this.viewShortSide = CAMERA_CONFIG.viewShortSideM;
    this.update(car, 0);
  }

  update(car: CarState, dt: number): void {
    const c = CAMERA_CONFIG;
    const turnBlend = dt > 0 ? 1 - Math.exp(-dt / c.turnSmoothingSeconds) : 1;
    this.heading += wrapAngle(car.heading - this.heading) * turnBlend;

    const speed = Math.hypot(car.forwardSpeed, car.sideSpeed);
    const wanted = Math.min(c.maxViewShortSideM, c.viewShortSideM + speed * c.zoomOutPerMps);
    const zoomBlend = dt > 0 ? 1 - Math.exp(-dt / c.zoomSmoothingSeconds) : 1;
    this.viewShortSide += (wanted - this.viewShortSide) * zoomBlend;

    const width = this.engine.getRenderWidth();
    const height = this.engine.getRenderHeight();
    const metresPerPixel = this.viewShortSide / Math.max(1, Math.min(width, height));
    const halfWidth = (width * metresPerPixel) / 2;
    const halfHeight = (height * metresPerPixel) / 2;
    this.camera.orthoLeft = -halfWidth;
    this.camera.orthoRight = halfWidth;
    this.camera.orthoTop = halfHeight;
    this.camera.orthoBottom = -halfHeight;

    const ahead = halfHeight * c.lookAheadShare;
    this.camera.position.set(
      car.x + Math.cos(this.heading) * ahead,
      c.heightM,
      car.y + Math.sin(this.heading) * ahead,
    );
    this.camera.rotation.y = yawFor(this.heading);
    this.view.centre = { x: this.camera.position.x, y: this.camera.position.z };
    this.view.heading = this.heading;
    this.view.halfWidthM = halfWidth;
    this.view.halfHeightM = halfHeight;
  }
}
