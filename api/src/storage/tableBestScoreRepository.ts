import { odata, TableClient } from '@azure/data-tables';
import type { BestScoreRecord } from '../domain/types';
import { BestScoreRepository, ConcurrencyConflictError, StoredBestScore } from './bestScoreRepository';

export const PARTITION_KEY = 'global';

interface BestScoreEntity {
  partitionKey: string;
  rowKey: string;
  name: string;
  score: number;
  kills: number;
  survivalMs: number;
  achievedAt: string;
}

function statusOf(err: unknown): number | undefined {
  return typeof err === 'object' && err !== null && 'statusCode' in err
    ? Number((err as { statusCode: unknown }).statusCode)
    : undefined;
}

// Table Storage stores JS integers as Int32. MAX_SURVIVAL_MS (86,400,000) < 2^31, so this is safe.
function toEntity(record: BestScoreRecord): BestScoreEntity {
  return {
    partitionKey: PARTITION_KEY,
    rowKey: record.oid,
    name: record.name,
    score: record.score,
    kills: record.kills,
    survivalMs: record.survivalMs,
    achievedAt: record.achievedAt,
  };
}

function toRecord(entity: BestScoreEntity): BestScoreRecord {
  return {
    oid: entity.rowKey,
    name: entity.name,
    score: Number(entity.score),
    kills: Number(entity.kills),
    survivalMs: Number(entity.survivalMs),
    achievedAt: entity.achievedAt,
  };
}

export class TableBestScoreRepository implements BestScoreRepository {
  private ensureTablePromise?: Promise<void>;

  constructor(private readonly client: TableClient) {}

  async get(oid: string): Promise<StoredBestScore | undefined> {
    await this.ensureTable();
    try {
      const entity = await this.client.getEntity<BestScoreEntity>(PARTITION_KEY, oid);
      return { record: toRecord(entity), etag: entity.etag };
    } catch (err) {
      if (statusOf(err) === 404) return undefined;
      throw err;
    }
  }

  async create(record: BestScoreRecord): Promise<void> {
    await this.ensureTable();
    try {
      await this.client.createEntity(toEntity(record));
    } catch (err) {
      if (statusOf(err) === 409) throw new ConcurrencyConflictError();
      throw err;
    }
  }

  async replace(record: BestScoreRecord, etag: string): Promise<void> {
    await this.ensureTable();
    try {
      // Conditional replace: fails with 412 if another request changed the row since we read it.
      await this.client.updateEntity(toEntity(record), 'Replace', { etag });
    } catch (err) {
      if (statusOf(err) === 412) throw new ConcurrencyConflictError();
      throw err;
    }
  }

  async listAll(): Promise<BestScoreRecord[]> {
    await this.ensureTable();
    const records: BestScoreRecord[] = [];
    const entities = this.client.listEntities<BestScoreEntity>({
      queryOptions: { filter: odata`PartitionKey eq ${PARTITION_KEY}` },
    });
    for await (const entity of entities) {
      records.push(toRecord(entity));
    }
    return records;
  }

  private ensureTable(): Promise<void> {
    if (!this.ensureTablePromise) {
      this.ensureTablePromise = this.client.createTable().then(
        () => undefined,
        (err: unknown) => {
          if (statusOf(err) === 409) return;
          this.ensureTablePromise = undefined;
          throw err;
        },
      );
    }
    return this.ensureTablePromise;
  }
}

let singleton: BestScoreRepository | undefined;

export function getBestScoreRepository(): BestScoreRepository {
  if (singleton) return singleton;

  const conn = process.env.STORAGE_CONNECTION_STRING;
  if (!conn) throw new Error('STORAGE_CONNECTION_STRING is not set');
  const table = process.env.BEST_SCORES_TABLE || 'BestScores';
  const insecure =
    conn.includes('UseDevelopmentStorage=true') ||
    /DefaultEndpointsProtocol=http(;|$)/i.test(conn) ||
    conn.includes('http://');

  const client = TableClient.fromConnectionString(conn, table, { allowInsecureConnection: insecure });
  singleton = new TableBestScoreRepository(client);
  return singleton;
}
