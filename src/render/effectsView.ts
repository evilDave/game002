import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import {
  EFFECT_KINDS,
  EFFECTS_CONFIG,
  type EffectKind,
  type WheelEffectSettings,
} from '../config/effects';
import type { EffectSpawn } from '../rules/wheelEffects';

/** The rendering group the particles are drawn in, after the ground, marks and car. */
const EFFECTS_RENDERING_GROUP = 1;

/** True on a phone or tablet, which makes fewer particles. */
export function onPhoneOrTablet(): boolean {
  return matchMedia('(pointer: coarse)').matches;
}

/** One kind's particles, and the spawns waiting for Babylon to make them this frame. */
interface KindParticles {
  system: ParticleSystem;
  queue: EffectSpawn[];
  next: number;
  /** The settings the system was last set up from, to notice a change from the dev menu. */
  applied: WheelEffectSettings | null;
  capacity: number;
}

/**
 * Dust, smoke, stones and turf thrown up by the wheels, drawn with Babylon's particle systems:
 * one per kind, made only where the rules say (`rules/wheelEffects.ts`). Each frame's spawns are
 * handed over as a count to make, and the system takes each one's place and velocity from them.
 */
export class EffectsView {
  private readonly kinds = new Map<EffectKind, KindParticles>();
  private readonly softTexture: DynamicTexture;
  private readonly grainTexture: DynamicTexture;
  private readonly phone = onPhoneOrTablet();

  constructor(private readonly scene: Scene) {
    // Drawn after everything in the first group, so over the see-through mark layers (which Babylon
    // draws after particles in the same group), keeping its depth so the car's body still hides them.
    scene.setRenderingAutoClearDepthStencil(EFFECTS_RENDERING_GROUP, false, false, false);
    const size = EFFECTS_CONFIG.textureSizePx;
    this.softTexture = dotTexture(scene, 'effect-puff', size, true);
    this.grainTexture = dotTexture(scene, 'effect-grain', size, false);
    for (const kind of EFFECT_KINDS) {
      const capacity = this.capacityOf(kind);
      this.kinds.set(kind, {
        system: this.makeSystem(kind, capacity),
        queue: [],
        next: 0,
        applied: null,
        capacity,
      });
    }
  }

  /** The share of the full number of particles to make here: fewer on phones and tablets. */
  rateShare(): number {
    return this.phone ? EFFECTS_CONFIG.phoneRateShare : EFFECTS_CONFIG.rateShare;
  }

  /** Makes this frame's particles, and follows any change to their settings. */
  show(spawns: readonly EffectSpawn[]): void {
    for (const [kind, k] of this.kinds) {
      this.follow(kind, k);
      k.queue = spawns.filter((s) => s.kind === kind);
      k.next = 0;
      // Babylon makes no more than it has room for; the rest of the queue is dropped next frame.
      k.system.manualEmitCount = k.queue.length;
    }
  }

  /** Clears every particle at once, for a fresh start. */
  clear(): void {
    for (const k of this.kinds.values()) {
      k.system.reset();
      k.queue = [];
      k.system.manualEmitCount = 0;
    }
  }

  private capacityOf(kind: EffectKind): number {
    const full = EFFECTS_CONFIG.kinds[kind].capacity;
    return Math.max(1, Math.round(this.phone ? full * EFFECTS_CONFIG.phoneCapacityShare : full));
  }

  private makeSystem(kind: EffectKind, capacity: number): ParticleSystem {
    const system = new ParticleSystem(`effect-${kind}`, capacity, this.scene);
    const k = () => this.kinds.get(kind)!;
    system.particleTexture = EFFECTS_CONFIG.kinds[kind].soft ? this.softTexture : this.grainTexture;
    system.emitter = Vector3.Zero();
    system.renderingGroupId = EFFECTS_RENDERING_GROUP;
    system.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    // Lives in seconds and speeds in metres per second.
    system.updateSpeed = 1 / 60;
    system.minEmitPower = 1;
    system.maxEmitPower = 1;
    system.emitRate = 0;
    system.manualEmitCount = 0;
    system.gravity = Vector3.Zero();
    system.minAngularSpeed = -1;
    system.maxAngularSpeed = 1;
    system.minInitialRotation = 0;
    system.maxInitialRotation = 2 * Math.PI;
    // The place is taken before the direction for each particle, so both read the same spawn.
    system.startPositionFunction = (_world, position) => {
      const s = k().queue[k().next];
      const height = EFFECTS_CONFIG.kinds[kind].heightM;
      if (s) position.set(s.x, height, s.y);
      else position.set(0, -10, 0);
    };
    system.startDirectionFunction = (_world, direction) => {
      const s = k().queue[k().next++];
      if (s) direction.set(s.vx, 0, s.vy);
      else direction.set(0, 0, 0);
    };
    system.start();
    return system;
  }

  /** Sets a kind's system up from its settings again when they have changed. */
  private follow(kind: EffectKind, k: KindParticles): void {
    const settings = EFFECTS_CONFIG.kinds[kind];
    if (k.applied && sameSettings(k.applied, settings) && k.capacity === this.capacityOf(kind)) {
      return;
    }
    if (k.capacity !== this.capacityOf(kind)) {
      k.system.dispose(false);
      k.capacity = this.capacityOf(kind);
      k.system = this.makeSystem(kind, k.capacity);
    }
    apply(k.system, settings);
    k.applied = { ...settings, colour: [...settings.colour], colour2: [...settings.colour2] };
  }
}

/** Puts one kind's settings into its particle system. */
function apply(system: ParticleSystem, s: WheelEffectSettings): void {
  system.minLifeTime = Math.min(s.lifeMinSeconds, s.lifeMaxSeconds);
  system.maxLifeTime = Math.max(s.lifeMinSeconds, s.lifeMaxSeconds);
  const colour = (c: readonly number[], alpha: number) =>
    new Color4(c[0] / 255, c[1] / 255, c[2] / 255, alpha);
  system.color1 = colour(s.colour, s.alpha);
  system.color2 = colour(s.colour2, s.alpha);
  // Fades to nothing over its life, keeping its colour.
  system.colorDead = colour(
    s.colour.map((v, i) => (v + s.colour2[i]) / 2),
    0,
  );
  for (const gradient of system.getSizeGradients()?.slice() ?? []) {
    system.removeSizeGradient(gradient.gradient);
  }
  const low = Math.max(0, 1 - s.sizeSpread);
  const high = 1 + s.sizeSpread;
  system.addSizeGradient(0, s.startSizeM * low, s.startSizeM * high);
  system.addSizeGradient(1, s.endSizeM * low, s.endSizeM * high);
  for (const gradient of system.getVelocityGradients()?.slice() ?? []) {
    system.removeVelocityGradient(gradient.gradient);
  }
  system.addVelocityGradient(0, 1);
  system.addVelocityGradient(1, s.endSpeedShare);
}

function sameSettings(a: WheelEffectSettings, b: WheelEffectSettings): boolean {
  for (const key of Object.keys(b) as (keyof WheelEffectSettings)[]) {
    const x = a[key];
    const y = b[key];
    if (Array.isArray(x) && Array.isArray(y)) {
      if (x.some((v, i) => v !== y[i])) return false;
    } else if (x !== y) return false;
  }
  return true;
}

/**
 * A white dot on a clear ground, generated: a soft puff fading out from its middle, or a small
 * hard grain with a softened edge. The particle's colour tints it.
 */
function dotTexture(scene: Scene, name: string, size: number, soft: boolean): DynamicTexture {
  const texture = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const context = texture.getContext() as CanvasRenderingContext2D;
  const r = size / 2;
  const gradient = context.createRadialGradient(r, r, 0, r, r, r);
  if (soft) {
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.7, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
  }
  context.clearRect(0, 0, size, size);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  texture.hasAlpha = true;
  texture.update();
  return texture;
}
