// Finds Babylon's EngineStore in the running game, in any build, so the bot can reach the scene.
// In the dev server it is in a file under node_modules/.vite/deps/; in a built copy it sits in a
// chunk whose name changes with every build. Either way it is the one script that holds
// `_LastCreatedScene`, imported by the same address the page used, so it is the same module.

/** The parts of a Babylon transform node the bot reads. */
export interface NodeLike {
  name: string;
  position: { x: number; z: number };
  rotation: { y: number };
  isEnabled(): boolean;
}

/** The parts of a Babylon scene the bot uses. */
export interface SceneLike {
  getEngine(): { getDeltaTime(): number };
  transformNodes: NodeLike[];
  onBeforeRenderObservable: {
    add(callback: () => void): unknown;
    remove(observer: unknown): boolean;
  };
}

export interface EngineStoreLike {
  LastCreatedScene: SceneLike | null;
}

/** The text every copy of EngineStore holds. */
export const ENGINE_STORE_MARK = '_LastCreatedScene';

/** The export of a module that is the EngineStore, or null. */
export function engineStoreIn(module: Record<string, unknown>): EngineStoreLike | null {
  for (const value of Object.values(module)) {
    if (
      (typeof value === 'function' || (typeof value === 'object' && value !== null)) &&
      'LastCreatedScene' in value
    ) {
      return value as unknown as EngineStoreLike;
    }
  }
  return null;
}

/** What finding the EngineStore needs from the page, apart from it for testing. */
export interface ScriptSource {
  /** Addresses of every script the page has loaded. */
  scriptUrls(): string[];
  fetchText(url: string): Promise<string>;
  load(url: string): Promise<Record<string, unknown>>;
}

/** The EngineStore of the game running in the page, or null if no script has one. */
export async function findEngineStore(source: ScriptSource): Promise<EngineStoreLike | null> {
  const urls = [...new Set(source.scriptUrls())];
  // The dev server names its file; look there first.
  urls.sort((a, b) => Number(!/engineStore/i.test(a)) - Number(!/engineStore/i.test(b)));
  for (const url of urls) {
    const text = await source.fetchText(url).catch(() => '');
    if (!text.includes(ENGINE_STORE_MARK)) continue;
    const store = engineStoreIn(await source.load(url));
    if (store) return store;
  }
  return null;
}

/** The page's own scripts: those it fetched, its script tags and its preloaded modules. */
export function pageScripts(): ScriptSource {
  return {
    scriptUrls: () => {
      const fetched = performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((url) => /\.(m?js|tsx?)$/.test(new URL(url).pathname));
      const tags = [...document.querySelectorAll<HTMLScriptElement>('script[src]')].map(
        (s) => s.src,
      );
      const preloads = [
        ...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]'),
      ].map((l) => l.href);
      return [...tags, ...preloads, ...fetched].filter(
        (url) => new URL(url).origin === location.origin,
      );
    },
    fetchText: (url) => fetch(url).then((response) => response.text()),
    load: (url) => import(/* @vite-ignore */ url),
  };
}
