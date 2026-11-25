import { describe, expect, it } from 'vitest';
import { createPendingStore, PENDING_KEY } from '../../src/net/pendingResult';

class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

describe('pendingResult', () => {
  it('round-trips a result', () => {
    const store = createPendingStore(new MemoryStorage());
    store.save({ kills: 4, survivalMs: 9000 });
    expect(store.load()).toEqual({ kills: 4, survivalMs: 9000 });
    store.clear();
    expect(store.load()).toBeNull();
  });

  it('drops corrupted JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem(PENDING_KEY, '{oops');
    expect(createPendingStore(storage).load()).toBeNull();
    expect(storage.getItem(PENDING_KEY)).toBeNull();
  });

  it('drops invalid values', () => {
    const storage = new MemoryStorage();
    storage.setItem(PENDING_KEY, JSON.stringify({ kills: -1, survivalMs: 0 }));
    expect(createPendingStore(storage).load()).toBeNull();
    expect(storage.getItem(PENDING_KEY)).toBeNull();
  });

  it('works without storage', () => {
    const store = createPendingStore(null);
    expect(() => store.save({ kills: 1, survivalMs: 1 })).not.toThrow();
    expect(store.load()).toBeNull();
  });

  it('swallows storage exceptions', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const store = createPendingStore(throwing);
    expect(() => store.save({ kills: 1, survivalMs: 1 })).not.toThrow();
    expect(store.load()).toBeNull();
    expect(() => store.clear()).not.toThrow();
  });
});
