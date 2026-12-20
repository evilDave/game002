import { describe, expect, it } from 'vitest';
import {
  ENGINE_STORE_MARK,
  engineStoreIn,
  findEngineStore,
  type ScriptSource,
} from './engineStore';

class FakeStore {
  static get LastCreatedScene() {
    return null;
  }
}

function page(scripts: Record<string, { text: string; exports: Record<string, unknown> }>) {
  const loaded: string[] = [];
  const source: ScriptSource = {
    scriptUrls: () => Object.keys(scripts),
    fetchText: async (url) => scripts[url].text,
    load: async (url) => {
      loaded.push(url);
      return scripts[url].exports;
    },
  };
  return { source, loaded };
}

describe('finding Babylon’s EngineStore', () => {
  it('takes the export that has LastCreatedScene', () => {
    expect(engineStoreIn({ a: 1, b: {}, o: FakeStore })).toBe(FakeStore);
    expect(engineStoreIn({ a: 1, b: {} })).toBeNull();
  });

  it('loads only the script that holds it, by the address the page used', async () => {
    const { source, loaded } = page({
      'https://game/assets/index-1a2b.js': { text: 'main', exports: {} },
      'https://game/assets/halfFloat-9z8y.js': {
        text: `class o { static ${ENGINE_STORE_MARK} = null }`,
        exports: { o: FakeStore, x: 2 },
      },
    });
    expect(await findEngineStore(source)).toBe(FakeStore);
    expect(loaded).toEqual(['https://game/assets/halfFloat-9z8y.js']);
  });

  it('is null when no script holds it', async () => {
    const { source } = page({ 'https://game/a.js': { text: 'nothing', exports: {} } });
    expect(await findEngineStore(source)).toBeNull();
  });
});
