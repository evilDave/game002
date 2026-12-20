import { describe, expect, it } from 'vitest';
import { CONTROLS_CONFIG } from '../../src/config/controls';
import { bestLineFile } from './bestLine';
import { BROWSER_MODULES, browserModule, racerPayload, toBrowserModule } from './browserScript';
import { centreSolution } from './line';
import { scoreSolution } from './search';
import { loadStage } from './stage';

describe('the modules served to the page', () => {
  it('are plain JavaScript importing one another by their .js addresses', () => {
    const js = toBrowserModule(
      "import { a } from '../driver';\nimport type { B } from './b';\nexport const c: number = a;",
    );
    expect(js).toContain("from '../driver.js'");
    expect(js).not.toContain('./b');
    expect(js).not.toContain(': number');
  });

  it('import only one another, never the game', () => {
    for (const path of Object.keys(BROWSER_MODULES)) {
      const js = browserModule(path)!;
      const imports = [...js.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      for (const spec of imports) {
        const served = new URL(spec, `http://racer${path}`).pathname;
        expect(BROWSER_MODULES, `${path} imports ${spec}`).toHaveProperty([served]);
      }
    }
  });

  it('serve nothing else', () => {
    expect(browserModule('/../stage.js')).toBeNull();
    expect(browserModule('/stage.js')).toBeNull();
  });
});

describe('the payload for a stage', () => {
  it('carries the line and the game’s own keys', () => {
    const stage = loadStage('test-straight');
    const solution = centreSolution(stage);
    const file = bestLineFile(stage, solution, scoreSolution(stage, solution), new Date(0));
    const payload = racerPayload(stage, file);
    expect(payload.line.x).toHaveLength(payload.line.v.length);
    expect(payload.game.keys.accelerate).toBe(CONTROLS_CONFIG.keys.accelerate[0]);
    expect(payload.game.start.x).toBeCloseTo(stage.track.start.x);
  });
});
