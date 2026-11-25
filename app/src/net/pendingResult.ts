import { isValidGameResult, type GameResult } from '@shared/scoring';

/** Result kept across a re-login (session expired at game over). sessionStorage = this tab only. */
export const PENDING_KEY = 'skyadventure.pendingResult';

export interface PendingStore {
  save(result: GameResult): void;
  load(): GameResult | null;
  clear(): void;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): StorageLike | null {
  try {
    // accessing sessionStorage itself can throw (blocked storage / privacy modes)
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function createPendingStore(storage: StorageLike | null = defaultStorage()): PendingStore {
  const clear = (): void => {
    try {
      storage?.removeItem(PENDING_KEY);
    } catch {
      // ignore
    }
  };

  return {
    save(result) {
      try {
        storage?.setItem(PENDING_KEY, JSON.stringify({ kills: result.kills, survivalMs: result.survivalMs }));
      } catch {
        // ignore: losing the pending result is acceptable
      }
    },
    load() {
      try {
        const raw = storage?.getItem(PENDING_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (isValidGameResult(parsed)) return { kills: parsed.kills, survivalMs: parsed.survivalMs };
      } catch {
        // fall through to clear
      }
      clear();
      return null;
    },
    clear,
  };
}
