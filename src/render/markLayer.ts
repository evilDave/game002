import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Scene } from '@babylonjs/core/scene';
import type { MarkSegment } from '../rules/marks';

interface Tile {
  texture: DynamicTexture;
  context: CanvasRenderingContext2D;
}

export interface MarkLayerOptions {
  name: string;
  widthM: number;
  heightM: number;
  pixelsPerMetre: number;
  tileSizePx: number;
  /** Height above the ground, metres, so layers stack in order. */
  heightAboveGroundM: number;
  tyreWidthM: number;
}

/**
 * A see-through layer over the ground that tyre marks are drawn onto. It is split into square
 * tiles so that drawing a mark only re-sends the tiles it touched to the graphics card.
 */
export class MarkLayer {
  private readonly tiles: Tile[] = [];
  private readonly columns: number;
  private readonly rows: number;
  private readonly dirty = new Set<number>();
  /** Tiles changed since they were last saved. */
  private readonly unsaved = new Set<number>();

  constructor(
    scene: Scene,
    private readonly options: MarkLayerOptions,
  ) {
    const { tileSizePx, pixelsPerMetre } = options;
    const tileM = tileSizePx / pixelsPerMetre;
    this.columns = Math.ceil(options.widthM / tileM);
    this.rows = Math.ceil(options.heightM / tileM);
    const material = (texture: DynamicTexture) => {
      const m = new StandardMaterial(`${options.name}-tile`, scene);
      // Unlit, and see-through wherever nothing has been drawn.
      m.emissiveTexture = texture;
      m.opacityTexture = texture;
      m.disableLighting = true;
      m.specularColor = Color3.Black();
      return m;
    };
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        const texture = new DynamicTexture(
          `${options.name}-${column}-${row}`,
          { width: tileSizePx, height: tileSizePx },
          scene,
          false,
        );
        texture.hasAlpha = true;
        texture.wrapU = Texture.CLAMP_ADDRESSMODE;
        texture.wrapV = Texture.CLAMP_ADDRESSMODE;
        const context = texture.getContext() as unknown as CanvasRenderingContext2D;
        context.lineCap = 'butt';
        texture.update();
        const mesh = CreateGround(
          `${options.name}-${column}-${row}`,
          { width: tileM, height: tileM },
          scene,
        );
        // Tiles run from the north-west corner, matching the canvas's top-left origin.
        mesh.position.set(
          (column + 0.5) * tileM,
          options.heightAboveGroundM,
          options.heightM - (row + 0.5) * tileM,
        );
        mesh.material = material(texture);
        mesh.isPickable = false;
        this.tiles.push({ texture, context });
      }
    }
  }

  get tileCount(): number {
    return this.tiles.length;
  }

  /** Draws one piece of mark in the given colour (red, green, blue, each 0 to 255). */
  draw(
    segment: MarkSegment,
    colour: readonly [number, number, number],
    alpha = segment.alpha,
  ): void {
    const { pixelsPerMetre: ppm, tileSizePx: size, heightM, tyreWidthM } = this.options;
    const x1 = segment.x1 * ppm;
    const y1 = (heightM - segment.y1) * ppm;
    const x2 = segment.x2 * ppm;
    const y2 = (heightM - segment.y2) * ppm;
    const reach = tyreWidthM * ppm;
    const c0 = Math.max(0, Math.floor((Math.min(x1, x2) - reach) / size));
    const c1 = Math.min(this.columns - 1, Math.floor((Math.max(x1, x2) + reach) / size));
    const r0 = Math.max(0, Math.floor((Math.min(y1, y2) - reach) / size));
    const r1 = Math.min(this.rows - 1, Math.floor((Math.max(y1, y2) + reach) / size));
    for (let row = r0; row <= r1; row++) {
      for (let column = c0; column <= c1; column++) {
        const index = row * this.columns + column;
        const { context } = this.tiles[index];
        const ox = column * size;
        const oy = row * size;
        context.strokeStyle = `rgba(${colour[0]}, ${colour[1]}, ${colour[2]}, ${alpha})`;
        context.lineWidth = reach;
        context.beginPath();
        context.moveTo(x1 - ox, y1 - oy);
        context.lineTo(x2 - ox, y2 - oy);
        context.stroke();
        this.dirty.add(index);
        this.unsaved.add(index);
      }
    }
  }

  clear(): void {
    const size = this.options.tileSizePx;
    this.tiles.forEach(({ context }, index) => {
      context.clearRect(0, 0, size, size);
      this.dirty.add(index);
    });
    this.unsaved.clear();
  }

  /** Sends changed tiles to the graphics card; call once a frame. */
  flush(): void {
    for (const index of this.dirty) this.tiles[index].texture.update();
    this.dirty.clear();
  }

  /** Images of the tiles changed since the last call, by tile index. */
  async takeUnsaved(): Promise<Map<number, Blob>> {
    const indices = [...this.unsaved];
    this.unsaved.clear();
    const images = new Map<number, Blob>();
    for (const index of indices) {
      const canvas = this.tiles[index].context.canvas;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
      if (blob) images.set(index, blob);
    }
    return images;
  }

  /** Puts saved tile images back. */
  async restore(images: Map<number, Blob>): Promise<void> {
    for (const [index, blob] of images) {
      const tile = this.tiles[index];
      if (!tile) continue;
      const bitmap = await createImageBitmap(blob);
      tile.context.drawImage(bitmap, 0, 0);
      bitmap.close();
      this.dirty.add(index);
    }
  }
}
