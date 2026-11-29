import type { BestScoreRecord } from '../domain/types';

export interface StoredBestScore {
  record: BestScoreRecord;
  etag: string;
}

/** Thrown when a conditional write loses a race (row already exists / etag mismatch). */
export class ConcurrencyConflictError extends Error {
  constructor(message = 'Concurrent modification detected') {
    super(message);
    this.name = 'ConcurrencyConflictError';
  }
}

export interface BestScoreRepository {
  get(oid: string): Promise<StoredBestScore | undefined>;
  /** Throws ConcurrencyConflictError if the row already exists. */
  create(record: BestScoreRecord): Promise<void>;
  /** Throws ConcurrencyConflictError if the etag no longer matches. */
  replace(record: BestScoreRecord, etag: string): Promise<void>;
  listAll(): Promise<BestScoreRecord[]>;
}

export class InMemoryBestScoreRepository implements BestScoreRepository {
  private readonly rows = new Map<string, StoredBestScore>();
  private version = 0;

  /** Test hook: runs once right before the next create/replace check, to simulate a concurrent writer. */
  onBeforeWrite?: () => void;

  async get(oid: string): Promise<StoredBestScore | undefined> {
    const row = this.rows.get(oid);
    return row ? { record: { ...row.record }, etag: row.etag } : undefined;
  }

  async create(record: BestScoreRecord): Promise<void> {
    this.runBeforeWriteHook();
    if (this.rows.has(record.oid)) throw new ConcurrencyConflictError();
    this.rows.set(record.oid, { record: { ...record }, etag: this.nextEtag() });
  }

  async replace(record: BestScoreRecord, etag: string): Promise<void> {
    this.runBeforeWriteHook();
    const current = this.rows.get(record.oid);
    if (!current || current.etag !== etag) throw new ConcurrencyConflictError();
    this.rows.set(record.oid, { record: { ...record }, etag: this.nextEtag() });
  }

  async listAll(): Promise<BestScoreRecord[]> {
    return [...this.rows.values()].map((row) => ({ ...row.record }));
  }

  /** Test helper: write directly, bypassing concurrency checks (simulates another request). */
  forceWrite(record: BestScoreRecord): void {
    this.rows.set(record.oid, { record: { ...record }, etag: this.nextEtag() });
  }

  private nextEtag(): string {
    this.version += 1;
    return `W/"${this.version}"`;
  }

  private runBeforeWriteHook(): void {
    const hook = this.onBeforeWrite;
    this.onBeforeWrite = undefined;
    hook?.();
  }
}
