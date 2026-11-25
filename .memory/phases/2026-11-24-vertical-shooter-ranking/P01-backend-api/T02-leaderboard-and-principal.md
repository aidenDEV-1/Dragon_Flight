# Task: T02 공용 타입 · 랭킹 정렬 · 인증 주체 파싱

## Status: pending

## Goal
API 응답 계약 타입, 개인 최고기록 목록을 순위표(Top 10 + 내 순위)로 만드는 순수 함수, 그리고 SWA 가 주입하는 `x-ms-client-principal` 헤더에서 사용자(oid, 표시 이름)를 안전하게 꺼내는 함수를 구현·테스트한다. 저장소/HTTP 없이 검증 가능한 규칙을 먼저 고정해 T03/T04 가 이를 조립만 하도록 한다.

## Decision Summary
- D04: 저장 키는 Entra 객체 ID(oid), 표시는 `name` 클레임. 클라이언트가 보낸 이름/ID 는 절대 신뢰하지 않음(헤더만 사용).
- D06/D07/D18/D19: 1인 1기록, 점수 내림차순 → 동점 시 `achievedAt` 오름차순(먼저 달성한 사람 우선), Top 10 + 내 순위.

## Implementation

### I01. API 계약 타입 (클라이언트 공유)

- Related Files:
  - `api/src/domain/types.ts` :: `BestScoreRecord`, `LeaderboardEntry`, `MyRank`, `LeaderboardResponse`, `SubmitScoreResponse`, `ApiErrorBody` — 서버/클라 공통 계약; new

#### Details
- T01 의 **공유 제약** 동일 적용(순수 TS, Node/Azure import 금지).
- **Signatures & Types**:
  ```ts
  export interface BestScoreRecord {
    oid: string;          // Entra object id (저장 RowKey)
    name: string;         // 표시 이름 (최대 50자)
    score: number;
    kills: number;
    survivalMs: number;
    achievedAt: string;   // ISO-8601 UTC, 최고기록 달성 시각
  }

  export interface LeaderboardEntry {
    rank: number;         // 1부터
    name: string;
    score: number;
    kills: number;
    survivalMs: number;
  }

  export interface MyRank extends LeaderboardEntry {}

  export interface LeaderboardResponse {
    top: LeaderboardEntry[]; // 최대 LEADERBOARD_SIZE 개
    me: MyRank | null;       // 기록 없으면 null
  }

  export interface SubmitScoreResponse {
    score: number;           // 이번 판 점수(서버 계산)
    best: { score: number; kills: number; survivalMs: number };
    isNewBest: boolean;
    rank: number;            // 제출 후 내 순위 (1부터)
  }

  export type ApiErrorCode = 'UNAUTHENTICATED' | 'INVALID_JSON' | 'INVALID_RESULT' | 'INTERNAL';
  export interface ApiErrorBody { error: ApiErrorCode }
  ```

### I02. 랭킹 정렬 / 순위표 생성

- Related Files:
  - `api/src/domain/leaderboard.ts` :: `LEADERBOARD_SIZE`, `compareRecords`, `buildLeaderboard`, `isBetterScore` — 순수 랭킹 규칙; new
  - `api/test/domain/leaderboard.test.ts` :: — 단위 테스트; new

#### Details
- **Signatures & Types**:
  ```ts
  import type { BestScoreRecord, LeaderboardResponse } from './types';

  export const LEADERBOARD_SIZE = 10;

  export function compareRecords(a: BestScoreRecord, b: BestScoreRecord): number;
  export function buildLeaderboard(
    records: readonly BestScoreRecord[],
    myOid: string,
    limit?: number, // 기본 LEADERBOARD_SIZE
  ): LeaderboardResponse;
  export function isBetterScore(existing: BestScoreRecord | undefined, newScore: number): boolean;
  ```
  - import 경로는 **확장자 없이** `'./types'` (api 는 CJS 출력이라 허용, Vite 도 허용).
- **Execution Flow / Logic**:
  1. `compareRecords`: (1) `b.score - a.score` (내림차순) → (2) 같으면 `a.achievedAt` 과 `b.achievedAt` 문자열 비교 오름차순(ISO UTC 이므로 사전순 = 시간순) → (3) 그래도 같으면 `a.oid.localeCompare(b.oid)` (결정적 순서 보장).
  2. `buildLeaderboard`: 입력을 **복사 후** 정렬(`[...records].sort(compareRecords)`, 원본 배열 변경 금지). 각 항목 rank = index + 1 (동점 공동순위 없음 — 동점은 달성 시각으로 이미 구분됨). `top` = 앞에서 `limit` 개를 `LeaderboardEntry`(oid·achievedAt 제외)로 매핑. `me` = 정렬 배열에서 `oid === myOid` 인 항목을 찾아 같은 형태로, 없으면 `null`. **응답에 oid 를 넣지 않는다**(타인 식별자 노출 방지).
  3. `isBetterScore`: `existing === undefined || newScore > existing.score`. **같은 점수는 false** — 먼저 달성한 기록(빠른 achievedAt)을 보존하기 위함.
- **테스트 케이스**:
  - 빈 배열 → `{ top: [], me: null }`
  - 12명 무작위 점수 → `top.length === 10`, 점수 내림차순, rank 1..10
  - 동점 2명: achievedAt 이른 쪽이 rank 작음
  - 내가 11위 → `top` 에 없지만 `me.rank === 11`
  - 나 없음 → `me === null`
  - 반환 객체에 `oid`/`achievedAt` 키 없음 (`expect(entry).not.toHaveProperty('oid')`)
  - 입력 배열 순서 불변 (호출 전후 deep equal)
  - `isBetterScore(undefined, 0) === true`, 기존 100 vs 100 → false, 101 → true, 99 → false

### I03. `x-ms-client-principal` 파싱

- Related Files:
  - `api/src/auth/principal.ts` :: `AuthenticatedUser`, `parseClientPrincipal`, `OID_CLAIM_TYPES`, `NAME_CLAIM_TYPES` — 인증 헤더 해석; new
  - `api/test/auth/principal.test.ts` :: — 단위 테스트; new

#### Details
- 이 파일은 `domain/` 이 아니므로 Node `Buffer` 사용 가능(클라이언트 공유 대상 아님).
- **헤더 형식** (SWA 가 API 로 전달): Base64 인코딩된 UTF-8 JSON
  ```json
  {
    "identityProvider": "aad",
    "userId": "d75b260a64504067bfc5b2905e3b8182",
    "userDetails": "hong@contoso.com",
    "userRoles": ["anonymous", "authenticated"],
    "claims": [{ "typ": "name", "val": "홍길동" }, { "typ": "http://schemas.microsoft.com/identity/claims/objectidentifier", "val": "..." }]
  }
  ```
  - `claims` 는 커스텀 공급자 사용 시 들어오며 **없을 수도 있음**(로컬 에뮬레이터는 사용자가 폼에 입력한 경우에만). 반드시 optional 처리.
  - SWA 의 `userId` 는 oid 와 **다른 값**(SWA 자체 ID)이다. oid 클레임이 있으면 그것을 쓰고, 없을 때만 `userId` 로 대체.
- **Signatures & Types**:
  ```ts
  export interface AuthenticatedUser { oid: string; name: string }

  export const OID_CLAIM_TYPES = [
    'http://schemas.microsoft.com/identity/claims/objectidentifier',
    'oid',
  ] as const;
  export const NAME_CLAIM_TYPES = ['name'] as const;
  export const MAX_NAME_LENGTH = 50;
  export const FALLBACK_NAME = '알 수 없음';

  export function parseClientPrincipal(headerValue: string | null | undefined): AuthenticatedUser | null;
  ```
- **Execution Flow / Logic**:
  1. `headerValue` 가 falsy → `null`.
  2. `Buffer.from(headerValue, 'base64').toString('utf8')` → `JSON.parse`. 예외 발생 시 `null` (throw 금지).
  3. 결과가 object 가 아니거나 `userRoles` 가 배열이 아니거나 `'authenticated'` 를 포함하지 않으면 `null`.
  4. `claims` = 배열이면 사용, 아니면 `[]`. 각 원소는 `typeof typ === 'string' && typeof val === 'string'` 인 것만 사용.
  5. `oid` = `OID_CLAIM_TYPES` 순서대로 찾은 첫 claim val → 없으면 `userId`(string 이고 비어있지 않을 때). 최종적으로 trim 후 빈 문자열이면 `null` 반환.
  6. `name` = `NAME_CLAIM_TYPES` claim val → 없으면 `userDetails` → 없으면 `FALLBACK_NAME`. `trim()` 후 `MAX_NAME_LENGTH` 자로 자르고(`Array.from(name).slice(0, 50).join('')` — 한글/이모지 서로게이트 안전), 결과가 빈 문자열이면 `FALLBACK_NAME`.
- **테스트 케이스** (헬퍼 `encode(obj) = Buffer.from(JSON.stringify(obj)).toString('base64')`):
  - null / '' / 'not-base64!!' / base64 of 'not json' → `null`
  - userRoles 에 authenticated 없음 → `null`
  - oid claim 있음 → oid = claim 값 (userId 무시)
  - 짧은 `oid` claim 만 있음 → 사용
  - claims 없음 → oid = userId, name = userDetails
  - name claim "  홍길동  " → "홍길동"
  - 60자 이름 → 50자로 절단
  - userId 빈 문자열 + oid claim 없음 → `null`
  - userDetails·name 모두 없음 → `'알 수 없음'`

## Acceptance Criteria
- [ ] `buildLeaderboard` 가 Top 10, 동점 규칙, 내 순위를 테스트대로 반환하고 응답에 oid 가 없다
- [ ] `parseClientPrincipal` 이 어떤 잘못된 입력에도 throw 하지 않고 `null` 을 반환한다
- [ ] `api/src/domain/types.ts`, `leaderboard.ts` 에 Node/Azure import 없음
- [ ] 빌드 성공

## Validation
- `npm --prefix api test` — scoring/leaderboard/principal 테스트 전부 PASS
- `npm --prefix api run build` — 오류 없음
- `grep -nE "from '(node:|@azure|fs|path)" api/src/domain/*.ts` — 출력 없음

## Commit Message
```text
feat(api): add leaderboard ranking rules and client principal parsing

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P01-backend-api
Task: T02-leaderboard-and-principal

- add shared API contract types for leaderboard and score submission
- rank best scores by score desc then earliest achievement, top 10 + my rank
- parse SWA x-ms-client-principal header preferring Entra oid and name claims
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
