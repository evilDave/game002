// Draws a stage's best line, as a picture to look at without the game:
//
//   npm run racer:picture -- <stage>
//
// The ground by surface, the gates, the line the bot aims along, and the path its car drove offline:
// dark to white with speed while accelerating, red where braking, orange where coasting and
// magenta with the handbrake on. Writes tools/racer/out/<stage>.png.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { readBestLine } from './bestLine';
import { RACER_CONFIG } from './config';
import { buildLine } from './line';
import { loadStage, stageIds } from './stage';

type Colour = [number, number, number];

/** A PNG file of an RGB image, `width` × `height`, three bytes a pixel, top row first. */
function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let j = 0; j < height; j++) {
    // Each row starts with its filter: none.
    raw.set(rgb.subarray(j * width * 3, (j + 1) * width * 3), j * (width * 3 + 1) + 1);
  }
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits per channel
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function main(): void {
  const stageId = process.argv[2];
  if (!stageId) throw new Error(`Which stage? One of: ${stageIds().join(', ')}.`);
  const stage = loadStage(stageId);
  const best = readBestLine(stage);
  if (!best.file)
    throw new Error(`No line for "${stage.id}": ${best.reason}. Run npm run racer first.`);
  const p = RACER_CONFIG.picture;
  const { track } = stage;
  const scale = p.pixelsPerM;
  const width = Math.round(track.widthM * scale);
  const height = Math.round(track.heightM * scale);
  const rgb = new Uint8Array(width * height * 3);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const surface = track.surfaceAt((i + 0.5) / scale, track.heightM - (j + 0.5) / scale);
      rgb.set(p.ground[surface] ?? p.otherGround, (j * width + i) * 3);
    }
  }
  const dot = (x: number, y: number, colour: Colour) => {
    const ci = Math.round(x * scale);
    const cj = Math.round((track.heightM - y) * scale);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const i = ci + di;
        const j = cj + dj;
        if (i >= 0 && j >= 0 && i < width && j < height) rgb.set(colour, (j * width + i) * 3);
      }
    }
  };
  for (const gate of track.gates) {
    for (let t = 0; t <= 1; t += 0.02) {
      dot(
        gate.a.x + (gate.b.x - gate.a.x) * t,
        gate.a.y + (gate.b.y - gate.a.y) * t,
        gate.isFinish ? p.finish : p.gate,
      );
    }
  }
  const line = buildLine(stage, best.file.solution);
  line.x.forEach((x, k) => dot(x, line.y[k], p.line));
  const path = best.file.path;
  path.x.forEach((x, k) => {
    const share = Math.min(1, path.speedMps[k] / p.fastMps);
    const colour: Colour = path.handbrake[k]
      ? p.handbrake
      : path.brake[k]
        ? p.brake
        : path.accelerate[k]
          ? ([0, 1, 2].map((c) =>
              Math.round(p.slow[c] + (p.fast[c] - p.slow[c]) * share),
            ) as Colour)
          : p.coast;
    dot(x, path.y[k], colour);
  });
  const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
  mkdirSync(out, { recursive: true });
  const file = join(out, `${stage.id}.png`);
  writeFileSync(file, encodePng(width, height, rgb));
  console.log(`${file} (${best.file.timeS.toFixed(2)} s)`);
}

main();
