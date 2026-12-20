import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  MarkTiles,
  type Colour,
  type Crew,
  type MarkTilesOptions,
  type Pixels,
} from '../../shared/markRaster';
import type { MarkSegment } from '../rules/marks';

interface Tile {
  texture: DynamicTexture;
  context: CanvasRenderingContext2D;
  /** The tile's pixels as the canvas takes them, sharing the pixels' memory. */
  image: ImageData | null;
  /** The part of the tile changed since it was last sent to the graphics card. */
  dirty: { left: number; top: number; right: number; bottom: number } | null;
}

export interface MarkLayerOptions extends MarkTilesOptions {
  name: string;
  /** Height above the ground, metres, so layers stack in order. */
  heightAboveGroundM: number;
}

/**
 * A see-through layer over the ground that tyre marks are drawn onto. Marks are drawn into pixel
 * tiles by the drawing code shared with the server (`MarkTiles`), and only the changed part of
 * each tile is copied to its texture and sent to the graphics card.
 */
export class MarkLayer {
  readonly marks: MarkTiles;
  private readonly tiles: Tile[] = [];
  private readonly meshes: Mesh[] = [];
  private readonly dirty = new Set<number>();
  /** Tiles changed since they were last saved. */
  private readonly unsaved = new Set<number>();

  /** With a crew, marks are kept within each surface's most and `maintain` fades them. */
  constructor(
    scene: Scene,
    private readonly options: MarkLayerOptions,
    crew?: Crew,
  ) {
    this.marks = new MarkTiles(options, crew);
    const { tileSizePx, pixelsPerMetre } = options;
    const tileM = tileSizePx / pixelsPerMetre;
    const material = (texture: DynamicTexture) => {
      const m = new StandardMaterial(`${options.name}-tile`, scene);
      // Unlit, and see-through wherever nothing has been drawn.
      m.emissiveTexture = texture;
      m.opacityTexture = texture;
      m.disableLighting = true;
      m.specularColor = Color3.Black();
      return m;
    };
    for (let row = 0; row < this.marks.rows; row++) {
      for (let column = 0; column < this.marks.columns; column++) {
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
        texture.update();
        const mesh = CreateGround(
          `${options.name}-${column}-${row}`,
          { width: tileM, height: tileM },
          scene,
        );
        // Tiles run from the north-west corner, matching the pixels' top-left origin.
        mesh.position.set(
          (column + 0.5) * tileM,
          options.heightAboveGroundM,
          options.heightM - (row + 0.5) * tileM,
        );
        mesh.material = material(texture);
        mesh.isPickable = false;
        this.meshes.push(mesh);
        this.tiles.push({ texture, context, image: null, dirty: null });
      }
    }
  }

  /** Takes the layer away, with its textures, for another stage. */
  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose(false, true);
    this.meshes.length = 0;
    this.tiles.length = 0;
    this.dirty.clear();
    this.unsaved.clear();
  }

  /** Shows or hides the whole layer. */
  set visible(visible: boolean) {
    for (const mesh of this.meshes) mesh.setEnabled(visible);
  }

  get tileCount(): number {
    return this.tiles.length;
  }

  /** Draws one piece of mark in the given colour (red, green, blue, each 0 to 255). */
  draw(segment: MarkSegment, colour: Colour, alpha = segment.alpha): void {
    for (const area of this.marks.draw(segment, colour, alpha)) {
      this.markDirty(area.index, area.x, area.y, area.x + area.width, area.y + area.height);
      this.unsaved.add(area.index);
    }
  }

  /** The track crew's visit, `visits` times over; true if it changed anything. */
  maintain(visits: number): boolean {
    const size = this.options.tileSizePx;
    const changed = this.marks.maintain(visits);
    for (const index of changed) {
      this.markDirty(index, 0, 0, size, size);
      this.unsaved.add(index);
    }
    return changed.length > 0;
  }

  clear(): void {
    this.marks.clear();
    const size = this.options.tileSizePx;
    this.tiles.forEach((tile, index) => {
      tile.image = null;
      tile.dirty = null;
      tile.context.clearRect(0, 0, size, size);
      tile.texture.update();
      this.dirty.delete(index);
    });
    this.unsaved.clear();
  }

  /** Sends changed tiles to the graphics card; call once a frame. */
  flush(): void {
    for (const index of this.dirty) {
      const tile = this.tiles[index];
      const pixels = this.marks.pixels(index);
      const area = tile.dirty;
      if (pixels && area) {
        if (tile.image?.data !== pixels)
          tile.image = new ImageData(pixels, this.options.tileSizePx);
        tile.context.putImageData(
          tile.image,
          0,
          0,
          area.left,
          area.top,
          area.right - area.left,
          area.bottom - area.top,
        );
        tile.texture.update();
      }
      tile.dirty = null;
    }
    this.dirty.clear();
  }

  /** Replaces a tile's pixels (for example with a tile from the server). */
  setTile(index: number, pixels: Pixels): void {
    if (!this.tiles[index]) return;
    this.marks.setPixels(index, pixels);
    const size = this.options.tileSizePx;
    this.markDirty(index, 0, 0, size, size);
  }

  /** Images of the tiles changed since the last call, by tile index. */
  async takeUnsaved(): Promise<Map<number, Blob>> {
    this.flush();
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
    const size = this.options.tileSizePx;
    for (const [index, blob] of images) {
      const tile = this.tiles[index];
      if (!tile) continue;
      const bitmap = await createImageBitmap(blob);
      tile.context.clearRect(0, 0, size, size);
      tile.context.drawImage(bitmap, 0, 0);
      bitmap.close();
      this.setTile(index, tile.context.getImageData(0, 0, size, size).data);
    }
  }

  private markDirty(index: number, left: number, top: number, right: number, bottom: number): void {
    const tile = this.tiles[index];
    const area = tile.dirty;
    tile.dirty = area
      ? {
          left: Math.min(area.left, left),
          top: Math.min(area.top, top),
          right: Math.max(area.right, right),
          bottom: Math.max(area.bottom, bottom),
        }
      : { left, top, right, bottom };
    this.dirty.add(index);
  }
}
