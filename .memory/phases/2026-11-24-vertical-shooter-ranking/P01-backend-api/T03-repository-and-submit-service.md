# Task: T03 BestScore 저장소 + 점수 제출 서비스

## Status: pending

## Goal
개인 최고기록을 Azure Table Storage(로컬은 Azurite)에 읽고 쓰는 저장소 인터페이스와 두 구현(Table / InMemory)을 만들고, "최고기록일 때만 갱신 + 이름은 항상 최신화 + 동시 제출 시 낮은 점수가 높은 점수를 덮어쓰지 않음"을 보장하는 `submitScore` 서비스를 구현·테스트한다.

## Decision Summary
- D06/D19: Table `BestScores`, PartitionKey `"global"`, RowKey `oid`, 필드 `name, score, kills, survivalMs, achievedAt`. 최고기록만 upsert, 전체 조회 후 메모리 정렬.
- D04: 이름은 제출 시마다 최신 값으로 갱신. D18: 점수는 서버가 재계산.
- 같은 사용자가 탭 두 개에서 동시에 제출해도 기록이 역전되지 않도록 **ETag 낙관적 동시성**(조건부 쓰기 + 재시도) 사용.

## Implementation

### I01. 저장소 인터페이스 + 오류 타입 + InMemory 구현

- Related Files:
  - `api/src/storage/bestScoreRepository.ts` :: `BestScoreRepository`, `StoredBestScore`, `ConcurrencyConflictError`, `InMemoryBestScoreRepository` — 저장소 계약; new

#### Details
- **Signatures & Types**:
  ```ts
  import type { BestScoreRecord } from '../domain/types';

  export interface StoredBestScore { record: BestScoreRecord; etag: string }

  export class ConcurrencyConflictError extends Error {
    constructor(message = 'Concurrent modification detected') { super(message); this.name = 'ConcurrencyConflictError'; }
  }

  export interface BestScoreRepository {
    get(oid: string): Promise<StoredBestScore | undefined>;
    /** 행이 이미 있으면 ConcurrencyConflictError */
    create(record: BestScoreRecord): Promise<void>;
    /** etag 불일치(다른 요청이 먼저 수정)면 ConcurrencyConflictError */
    replace(record: BestScoreRecord, etag: string): Promise<void>;
    listAll(): Promise<BestScoreRecord[]>;
  }

  export class InMemoryBestScoreRepository implements BestScoreRepository {
    private rows = new Map<string, StoredBestScore>();
    private version = 0;
    // get: 복사본 반환 ({ record: { ...row.record }, etag })
    // create: has(oid) → throw ConcurrencyConflictError; else set with etag = `W/"${++version}"`
    // replace: 없거나 etag !== 현재 etag → throw ConcurrencyConflictError; else 새 etag 로 set
    // listAll: 모든 record 의 복사본 배열
    /** 테스트 전용: 다음 replace/create 직전에 끼어드는 동시 쓰기를 흉내 */
    onBeforeWrite?: () => void;
  }
  ```
  - `onBeforeWrite` 는 `create`/`replace` 진입 직후, 검사 **전에** 1회 호출 후 `undefined` 로 초기화(테스트에서 경쟁 상황 재현용).
  - 반환 시 반드시 객체 복사(호출자가 내부 상태를 변형 못 하게).

### I02. Azure Table 구현 + 팩토리

- Related Files:
  - `api/src/storage/tableBestScoreRepository.ts` :: `TableBestScoreRepository`, `PARTITION_KEY`, `getBestScoreRepository` — 실제 저장소; new

#### Details
- **Signatures & Types**:
  ```ts
  import { TableClient, odata } from '@azure/data-tables';
  import type { BestScoreRecord } from '../domain/types';
  import { BestScoreRepository, ConcurrencyConflictError, StoredBestScore } from './bestScoreRepository';

  export const PARTITION_KEY = 'global';

  interface BestScoreEntity {
    partitionKey: string; rowKey: string;
    name: string; score: number; kills: number; survivalMs: number; achievedAt: string;
  }

  export class TableBestScoreRepository implements BestScoreRepository {
    constructor(private readonly client: TableClient) {}
    private ensureTablePromise?: Promise<void>;
    private ensureTable(): Promise<void>;
    get(oid: string): Promise<StoredBestScore | undefined>;
    create(record: BestScoreRecord): Promise<void>;
    replace(record: BestScoreRecord, etag: string): Promise<void>;
    listAll(): Promise<BestScoreRecord[]>;
  }

  export function getBestScoreRepository(): BestScoreRepository; // 모듈 싱글턴
  ```
- **Execution Flow / Logic**:
  1. `ensureTable`: 최초 1회만 `client.createTable()` 실행해 Promise 캐시. 상태코드 409(이미 존재)는 무시, 그 외 오류는 캐시를 지우고(`ensureTablePromise = undefined`) 재throw. 모든 public 메서드 첫 줄에서 `await this.ensureTable()`.
  2. `get`: `client.getEntity<BestScoreEntity>(PARTITION_KEY, oid)` → `{ record: toRecord(e), etag: e.etag }`. 오류의 `statusCode === 404` 면 `undefined`, 그 외 재throw.
  3. `create`: `client.createEntity(toEntity(record))`; `statusCode === 409` → `ConcurrencyConflictError`.
  4. `replace`: `client.updateEntity(toEntity(record), 'Replace', { etag })`; `statusCode === 412` → `ConcurrencyConflictError`. (`upsertEntity` 는 etag 조건을 못 걸어서 **사용 금지**.)
  5. `listAll`: `client.listEntities<BestScoreEntity>({ queryOptions: { filter: odata\`PartitionKey eq ${PARTITION_KEY}\` } })` 를 `for await` 로 순회해 `toRecord` 배열 반환.
  6. 매핑: `toEntity(r) = { partitionKey: PARTITION_KEY, rowKey: r.oid, name, score, kills, survivalMs, achievedAt }`, `toRecord(e) = { oid: e.rowKey, name: e.name, score: Number(e.score), kills: Number(e.kills), survivalMs: Number(e.survivalMs), achievedAt: e.achievedAt }`. (Table 은 정수를 Int32 로 저장. `survivalMs` 최대 86,400,000 < 2^31 이므로 안전 — T01 의 `MAX_SURVIVAL_MS` 를 바꾸면 이 가정이 깨짐.)
  7. 오류 statusCode 읽기 헬퍼: `function statusOf(err: unknown): number | undefined { return typeof err === 'object' && err !== null && 'statusCode' in err ? Number((err as { statusCode: unknown }).statusCode) : undefined; }`
  8. `getBestScoreRepository`:
     - `const conn = process.env.STORAGE_CONNECTION_STRING`; 없으면 `throw new Error('STORAGE_CONNECTION_STRING is not set')`.
     - `const table = process.env.BEST_SCORES_TABLE || 'BestScores'`.
     - `const insecure = conn.includes('UseDevelopmentStorage=true') || /DefaultEndpointsProtocol=http(;|$)/i.test(conn) || conn.includes('http://');`
     - `TableClient.fromConnectionString(conn, table, { allowInsecureConnection: insecure })` → `new TableBestScoreRepository(client)` 를 모듈 변수에 캐시 후 반환.
- Table 구현은 Azurite 의존이라 **단위 테스트 대상 아님**. T04 로컬 실행에서 수동 검증.

### I03. 점수 제출 서비스

- Related Files:
  - `api/src/services/submitScore.ts` :: `submitScore`, `MAX_SUBMIT_ATTEMPTS` — 최고기록 갱신 오케스트레이션; new
  - `api/test/services/submitScore.test.ts` :: — InMemory 저장소 기반 테스트; new

#### Details
- `services/` 는 `domain/` 이 아니므로 클라이언트 공유 대상 아님.
- **Signatures & Types**:
  ```ts
  import type { AuthenticatedUser } from '../auth/principal';
  import { calculateScore, GameResult } from '../domain/scoring';
  import { buildLeaderboard, isBetterScore } from '../domain/leaderboard';
  import type { BestScoreRecord, SubmitScoreResponse } from '../domain/types';
  import { BestScoreRepository, ConcurrencyConflictError } from '../storage/bestScoreRepository';

  export const MAX_SUBMIT_ATTEMPTS = 3;

  export async function submitScore(
    repo: BestScoreRepository,
    user: AuthenticatedUser,
    result: GameResult,     // 호출 전 isValidGameResult 통과 보장
    now: Date = new Date(),
  ): Promise<SubmitScoreResponse>;
  ```
- **Execution Flow / Logic**:
  1. `score = calculateScore(result.kills, result.survivalMs)`; `candidate: BestScoreRecord = { oid: user.oid, name: user.name, score, kills: result.kills, survivalMs: result.survivalMs, achievedAt: now.toISOString() }`.
  2. `for attempt in 1..MAX_SUBMIT_ATTEMPTS`:
     - `existing = await repo.get(user.oid)`
     - `existing` 없음 → `await repo.create(candidate)`; `isNewBest = true`; `best = candidate`; break.
     - `isBetterScore(existing.record, score)` → `await repo.replace(candidate, existing.etag)`; `isNewBest = true`; `best = candidate`; break.
     - 아니고 `existing.record.name !== user.name` → `await repo.replace({ ...existing.record, name: user.name }, existing.etag)`; `isNewBest = false`; `best = existing.record`; break. (기록·achievedAt 은 유지, 이름만 갱신)
     - 그 외 → 쓰기 없음; `isNewBest = false`; `best = existing.record`; break.
     - `ConcurrencyConflictError` 를 catch 하면 다음 attempt 로 continue (처음부터 다시 get). 그 외 오류는 재throw.
  3. 모든 attempt 가 충돌이면 `throw new ConcurrencyConflictError('Exceeded submit retries')` (핸들러가 500 처리).
  4. `records = await repo.listAll()`; `board = buildLeaderboard(records, user.oid)`; `rank = board.me?.rank` — 방금 저장했으므로 정상이라면 존재. 없으면(극단적 경쟁/삭제) `rank = records.length + 1` 로 대체.
  5. 반환 `{ score, best: { score: best.score, kills: best.kills, survivalMs: best.survivalMs }, isNewBest, rank }`.
- **테스트 케이스** (`now` 는 고정 `new Date('2026-01-01T00:00:00Z')` 등 주입):
  - 첫 제출 → isNewBest true, repo 에 1행, rank 1, score 계산 일치
  - 더 높은 점수 재제출 → isNewBest true, 행 갱신(achievedAt 새 값)
  - 같은 점수 재제출 → isNewBest false, achievedAt **변경 없음**
  - 낮은 점수 → isNewBest false, best 는 기존 기록, 행 불변
  - 낮은 점수 + 이름 변경 → 행의 name 만 바뀌고 score/achievedAt 유지
  - 다른 사용자 3명 기록 후 내 제출 → rank 가 정렬 규칙과 일치
  - 경쟁: `repo.onBeforeWrite = () => { /* 같은 oid 로 더 높은 점수를 내부 map 에 직접 써넣고 etag 변경 */ }` → 1차 replace 가 충돌 → 재시도 시 기존(더 높은) 기록을 보고 isNewBest false, 최종 저장 점수는 높은 쪽
  - 항상 충돌하는 가짜 repo(get 은 반환, replace/create 는 항상 `ConcurrencyConflictError`) → `submitScore` 가 reject, create/replace 호출 횟수 === `MAX_SUBMIT_ATTEMPTS`
  - repo.get 이 일반 Error throw → 그대로 reject (재시도 안 함, 호출 1회)

## Acceptance Criteria
- [ ] InMemory 저장소로 위 서비스 테스트 전부 통과
- [ ] Table 구현이 `upsertEntity` 를 쓰지 않고 create(409)/update+etag(412) 로 충돌을 `ConcurrencyConflictError` 로 변환
- [ ] `getBestScoreRepository` 가 Azurite 연결 문자열에서 `allowInsecureConnection: true` 로 생성
- [ ] 빌드 성공

## Validation
- `npm --prefix api test` — submitScore 포함 전체 PASS
- `npm --prefix api run build` — 오류 없음
- `grep -n "upsertEntity" -r api/src` — 출력 없음

## Commit Message
```text
feat(api): add best score repository and concurrency-safe submit service

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P01-backend-api
Task: T03-repository-and-submit-service

- add repository contract with in-memory and Azure Table implementations
- use etag conditional writes to prevent lower scores overwriting higher ones
- add submitScore service that keeps personal best and refreshes display name
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
