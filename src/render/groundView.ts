import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { GROUND_CONFIG } from '../config/ground';
import { createRandom } from '../random';
import type { Track } from '../rules/track';
import type { SurfaceMap } from '../../shared/surfaceMap';
import { clamp01, createGroundSampler, surfaceShares } from '../rules/ground';
import { createPatches } from '../rules/patches';

type Rgb = [number, number, number];

/**
 * Paints the whole ground once, when the track is built: grass, gravel, the road with its
 * shoulders, and the start and finish lines. Each pixel's surfaces go into `surfaces` as it is
 * painted, for the track crew, when its pixels line up with the ground's. Beyond the stage,
 * generated grass reaches as far as any window shows, seamless with the stage's own. Returns a
 * way to take it all away again, for another stage.
 */
export function createGroundView(
  scene: Scene,
  track: Track,
  surfaces: SurfaceMap,
): { dispose(): void } {
  const g = GROUND_CONFIG;
  const ppm = g.pixelsPerMetre;
  const width = Math.round(track.widthM * ppm);
  const height = Math.round(track.heightM * ppm);
  const texture = new DynamicTexture('ground', { width, height }, scene, true);
  const context = texture.getContext() as unknown as CanvasRenderingContext2D;
  const image = context.createImageData(width, height);
  const data = image.data;

  const sample = createGroundSampler(track, g);
  const grain = createRandom(g.seed + 2);
  const record = surfaces.options.pixelsPerMetre === ppm;

  for (let py = 0; py < height; py++) {
    const y = track.heightM - (py + 0.5) / ppm;
    for (let px = 0; px < width; px++) {
      const x = (px + 0.5) / ppm;
      const here = sample(x, y);
      const { patch, gravelGround, shoulder, road } = here;
      if (record) surfaces.record(px, py, surfaceShares(here));

      // Open ground: grass, or loose gravel.
      let colour = mix(grassFor(patch), g.looseGravelColour, gravelGround);

      // The shoulder, then the road itself, each with a soft wandering edge.
      if (shoulder > 0 || road > 0) {
        colour = mix(colour, g.looseGravelColour, shoulder);
        const roadSurface = mix(g.tarmacColour, g.packedGravelColour, gravelGround);
        colour = mix(colour, roadSurface, road);
      }

      const speckle = (grain() - 0.5) * 2 * g.grainSteps;
      const i = (py * width + px) * 4;
      data[i] = colour[0] + speckle;
      data[i + 1] = colour[1] + speckle;
      data[i + 2] = colour[2] + speckle;
      data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  drawLines(context, track, ppm);
  texture.update();
  texture.wrapU = Texture.CLAMP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;

  const ground = CreateGround('ground', { width: track.widthM, height: track.heightM }, scene);
  ground.position.set(track.widthM / 2, 0, track.heightM / 2);
  const material = new StandardMaterial('ground', scene);
  // Unlit: the painted colours show exactly as painted.
  material.emissiveTexture = texture;
  material.disableLighting = true;
  material.specularColor = Color3.Black();
  ground.material = material;
  ground.isPickable = false;

  const grass = createGrassBeyond(scene, track);
  return {
    dispose: () => {
      ground.dispose(false, true);
      grass.dispose(false, true);
    },
  };
}

/** Grass in light and dark patches, for a place's patch value. */
function grassFor(patch: number): Rgb {
  const g = GROUND_CONFIG;
  return mix(g.grassColour, g.grassDarkColour, clamp01((patch - 0.5) * g.patchStrength * 2 + 0.5));
}

/**
 * Grass beyond the stage, as far as any window shows: one square of grass painted once and
 * repeated over a large plane under the stage. The ground's patches repeat on the same square
 * (`createPatches`), so where the two meet the patches run on unbroken.
 */
function createGrassBeyond(scene: Scene, track: Track): Mesh {
  const g = GROUND_CONFIG;
  const ppm = g.pixelsPerMetre;
  const tileM = g.grassTileM;
  const patches = createPatches(g.seed, g.patchSizeM, tileM);
  const size = Math.round(tileM * ppm);
  const texture = new DynamicTexture('grass', { width: size, height: size }, scene, true);
  const context = texture.getContext() as unknown as CanvasRenderingContext2D;
  const image = context.createImageData(size, size);
  const data = image.data;
  const grain = createRandom(g.seed + 4);
  for (let py = 0; py < size; py++) {
    // The top row of the picture is the north edge of the square, as on the stage.
    const y = tileM - (py + 0.5) / ppm;
    for (let px = 0; px < size; px++) {
      const colour = grassFor(patches((px + 0.5) / ppm, y));
      const speckle = (grain() - 0.5) * 2 * g.grainSteps;
      const i = (py * size + px) * 4;
      data[i] = colour[0] + speckle;
      data[i + 1] = colour[1] + speckle;
      data[i + 2] = colour[2] + speckle;
      data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  texture.update();
  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;

  // Whole squares each way from a centre on the squares' grid, so the squares line up with the
  // world's origin, where the ground's pattern starts.
  const tilesEachWay = Math.ceil(g.grassReachM / tileM);
  const width = 2 * tilesEachWay * tileM;
  texture.uScale = 2 * tilesEachWay;
  texture.vScale = 2 * tilesEachWay;
  const grass = CreateGround('grass', { width, height: width }, scene);
  grass.position.set(
    Math.round(track.widthM / 2 / tileM) * tileM,
    -0.05,
    Math.round(track.heightM / 2 / tileM) * tileM,
  );
  const material = new StandardMaterial('grass', scene);
  material.emissiveTexture = texture;
  material.disableLighting = true;
  material.specularColor = Color3.Black();
  grass.material = material;
  grass.isPickable = false;
  return grass;
}

/** The white start line and the chequered finish line, painted across the road. */
function drawLines(context: CanvasRenderingContext2D, track: Track, ppm: number): void {
  const lineWidth = GROUND_CONFIG.lineWidthM * ppm;
  const roadWidth = track.roadWidthM * ppm;
  const toCanvas = (x: number, y: number) => [x * ppm, (track.heightM - y) * ppm] as const;

  context.save();
  context.translate(...toCanvas(track.start.x, track.start.y));
  // Canvas y points south, so angles turn the other way.
  context.rotate(-track.start.heading);
  context.fillStyle = 'rgba(240, 240, 240, 0.9)';
  context.fillRect(-lineWidth / 2, -roadWidth / 2, lineWidth / 2, roadWidth);
  context.restore();

  const finish = track.gates[track.gates.length - 1];
  const centre = { x: (finish.a.x + finish.b.x) / 2, y: (finish.a.y + finish.b.y) / 2 };
  context.save();
  context.translate(...toCanvas(centre.x, centre.y));
  context.rotate(-finish.heading);
  const square = lineWidth / 2;
  const squares = Math.round(roadWidth / square);
  for (let column = 0; column < 2; column++) {
    for (let row = 0; row < squares; row++) {
      context.fillStyle = (row + column) % 2 === 0 ? '#f0f0f0' : '#202020';
      context.fillRect(-square + column * square, -roadWidth / 2 + row * square, square, square);
    }
  }
  context.restore();
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
