import type { RecentRun } from '../../shared/protocol';
import type { BestRun, RecordStore } from './records';

const DATABASE = 'game002';
const STORE = 'records';

/** Keeps records in the browser's IndexedDB, which holds images and survives reloads. */
export class BrowserRecordStore implements RecordStore {
  private database: Promise<IDBDatabase>;

  constructor() {
    this.database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async loadBest(trackKey: string): Promise<BestRun | null> {
    const stored = await this.get<StoredBest>(`${trackKey}/best`);
    return stored
      ? {
          timeSeconds: stored.timeSeconds,
          segments: unpackSegments(stored.packed),
          splits: stored.splits ?? null,
        }
      : null;
  }

  async saveBest(trackKey: string, best: BestRun): Promise<void> {
    const stored: StoredBest = {
      timeSeconds: best.timeSeconds,
      packed: packSegments(best.segments),
      splits: best.splits,
    };
    await this.put(`${trackKey}/best`, stored);
  }

  async loadMarkTiles(trackKey: string): Promise<Map<number, Blob>> {
    const tiles = new Map<number, Blob>();
    const prefix = `${trackKey}/tile/`;
    const keys = await this.keysStartingWith(prefix);
    for (const key of keys) {
      const blob = await this.get<Blob>(key);
      if (blob) tiles.set(Number(key.slice(prefix.length)), blob);
    }
    return tiles;
  }

  async saveMarkTile(trackKey: string, index: number, image: Blob): Promise<void> {
    await this.put(`${trackKey}/tile/${index}`, image);
  }

  async loadRecentRuns(trackKey: string): Promise<RecentRun[]> {
    return (await this.get<RecentRun[]>(`${trackKey}/recent`)) ?? [];
  }

  async saveRecentRuns(trackKey: string, runs: RecentRun[]): Promise<void> {
    await this.put(`${trackKey}/recent`, runs);
  }

  async clear(trackKey: string): Promise<void> {
    const keys = await this.keysStartingWith(`${trackKey}/`);
    const store = await this.store('readwrite');
    await Promise.all(keys.map((key) => done(store.delete(key))));
  }

  private async store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.database).transaction(STORE, mode).objectStore(STORE);
  }

  private async get<T>(key: string): Promise<T | undefined> {
    return done((await this.store('readonly')).get(key)) as Promise<T | undefined>;
  }

  private async put(key: string, value: unknown): Promise<void> {
    await done((await this.store('readwrite')).put(value, key));
  }

  private async keysStartingWith(prefix: string): Promise<string[]> {
    const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);
    const keys = await done((await this.store('readonly')).getAllKeys(range));
    return keys.map(String);
  }
}

interface StoredBest {
  timeSeconds: number;
  /** Segments as x1, y1, x2, y2, alpha, surface number, repeated. */
  packed: Float32Array;
  /** Missing from a best kept before splits were. */
  splits?: number[] | null;
}

const SURFACES = ['tarmac', 'gravel', 'grass'] as const;

function packSegments(segments: BestRun['segments']): Float32Array {
  const packed = new Float32Array(segments.length * 6);
  segments.forEach((s, i) => {
    packed.set([s.x1, s.y1, s.x2, s.y2, s.alpha, SURFACES.indexOf(s.surface)], i * 6);
  });
  return packed;
}

function unpackSegments(packed: Float32Array): BestRun['segments'] {
  const segments: BestRun['segments'] = [];
  for (let i = 0; i < packed.length; i += 6) {
    segments.push({
      x1: packed[i],
      y1: packed[i + 1],
      x2: packed[i + 2],
      y2: packed[i + 3],
      alpha: packed[i + 4],
      surface: SURFACES[packed[i + 5]] ?? 'tarmac',
    });
  }
  return segments;
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
