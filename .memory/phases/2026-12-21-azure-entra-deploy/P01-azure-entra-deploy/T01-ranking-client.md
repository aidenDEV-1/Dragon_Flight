# Task: T01 API bossScore 수정 + 게임용 랭킹 클라이언트

## Status: done

## Goal
- **서버 점수 버그**: 서버가 저장하는 점수가 게임 화면의 점수(처치 + 생존 초×10 + 보스 점수)와 같아진다. 지금 `submitScoreHandler`는 `bossScore`를 버려서, 보스를 잡아도 서버 점수가 5000점 이상 낮게 저장된다.
- **랭킹 클라이언트**: 게임(브라우저)이 `/api/leaderboard`, `/api/scores`를 부르는 작은 모듈을 만든다.
  - 실패(로컬 Vite에는 API가 없어 HTML이 옴, 401, 500, 네트워크 오류, 시간 초과)는 모두 `null`로 돌려준다.
  - 그래서 화면 코드는 분기 하나로 끝난다.

## Decision Summary
- D03(게임 + 랭킹), D05(위조 방지는 지금 그대로: 범위 검사 + 서버 재계산).
- **클라이언트는 순수 TS다**(phaser import 금지). `fetch`를 인자로 주입받아 Vitest(node 환경)에서 가짜 fetch로 테스트한다. 타입은 `@shared/*`(= `api/src/domain/*`)를 그대로 쓴다.

## Implementation

### I01. API: bossScore 전달

- Related Files:
  - `api/src/handlers/submitScoreHandler.ts` :: `createSubmitScoreHandler` — modify
  - `api/test/handlers/handlers.test.ts` — modify
  - `api/src/services/submitScore.ts` — read-only. 이미 `calculateScore(kills, survivalMs, result.bossScore ?? 0)`이다.

#### Details
- 현재 코드(버그):
  ```ts
  // Only kills/survivalMs are forwarded; any name/id in the body is ignored.
  const result = await submitScore(getRepo(), user, { kills: body.kills, survivalMs: body.survivalMs }, now());
  ```
- 변경 후:
  ```ts
  // Only the game numbers are forwarded; any name/id in the body is ignored.
  const result = await submitScore(
    getRepo(), user,
    { kills: body.kills, survivalMs: body.survivalMs, ...(body.bossScore !== undefined ? { bossScore: body.bossScore } : {}) },
    now(),
  );
  ```
  `body`는 `isValidGameResult`를 통과했으므로 `GameResult` 타입이다(`bossScore?: number`, 0..10,000,000 정수).
- 테스트 추가(`describe('submitScore handler')` 안):
  ```ts
  it('counts the boss score sent by the game', async () => {
    const { submit } = setup();
    const res = await submit(post('{"kills":3,"survivalMs":12500,"bossScore":5000}', { 'x-ms-client-principal': principal('a', 'A') }), ctx());
    expect(res.status).toBe(200);
    expect((res.jsonBody as { score: number }).score).toBe(3 + 12 * 10 + 5000);
  });
  ```
  기존 테스트 `'stores a valid result and returns the computed score'`(bossScore 없음)는 그대로 통과해야 한다.

### I02. 게임용 랭킹 클라이언트

- Related Files:
  - `app/src/logic/rankingApi.ts` — new
  - `api/src/domain/types.ts` :: `LeaderboardResponse`, `LeaderboardEntry`, `SubmitScoreResponse` — read-only
  - `api/src/domain/scoring.ts` :: `GameResult` — read-only

#### Details
- 파일 전체:
  ```ts
  // Talks to the ranking API (Azure Static Web Apps managed functions). Pure: must not import phaser.
  // Any failure (no API in local Vite = index.html, 401, 5xx, network, timeout) comes back as null.
  import type { GameResult } from '@shared/scoring';
  import type { LeaderboardEntry, LeaderboardResponse, SubmitScoreResponse } from '@shared/types';

  export const RANKING_API = { leaderboard: '/api/leaderboard', scores: '/api/scores' } as const;
  export const RANKING_TIMEOUT_MS = 8000;
  /** rows on the hall of fame rank sheet */
  export const RANKING_ROWS = 7;

  export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
  const browserFetch: FetchLike = (url, init) => fetch(url, init);

  async function requestJson(f: FetchLike, url: string, init: RequestInit = {}): Promise<unknown | null> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), RANKING_TIMEOUT_MS);
    try {
      const res = await f(url, {
        ...init,
        signal: ctl.signal,
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      });
      if (!res.ok) return null;
      if (!(res.headers.get('content-type') ?? '').includes('application/json')) return null;
      return (await res.json()) as unknown;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

  export function isLeaderboardEntry(v: unknown): v is LeaderboardEntry {
    const e = v as Partial<LeaderboardEntry> | null;
    return !!e && isNum(e.rank) && typeof e.name === 'string' && isNum(e.score) && isNum(e.kills) && isNum(e.survivalMs);
  }

  export function isLeaderboardResponse(v: unknown): v is LeaderboardResponse {
    const b = v as Partial<LeaderboardResponse> | null;
    return !!b && Array.isArray(b.top) && b.top.every(isLeaderboardEntry) && (b.me === null || isLeaderboardEntry(b.me));
  }

  /** company top list + my rank; null when the API is not there or failed */
  export async function fetchLeaderboard(f: FetchLike = browserFetch): Promise<LeaderboardResponse | null> {
    const v = await requestJson(f, RANKING_API.leaderboard);
    return isLeaderboardResponse(v) ? v : null;
  }

  /** sends one finished run; the server recomputes the score. null on any failure */
  export async function submitRun(result: GameResult, f: FetchLike = browserFetch): Promise<SubmitScoreResponse | null> {
    const body = JSON.stringify({ kills: result.kills, survivalMs: result.survivalMs, bossScore: result.bossScore ?? 0 });
    const v = (await requestJson(f, RANKING_API.scores, { method: 'POST', body })) as Partial<SubmitScoreResponse> | null;
    return v && isNum(v.score) && isNum(v.rank) && typeof v.isNewBest === 'boolean' ? (v as SubmitScoreResponse) : null;
  }

  /** at most `max` code points, with an ellipsis when cut (Korean / emoji safe) */
  export function shortName(name: string, max = 8): string {
    const cps = Array.from(name);
    return cps.length <= max ? name : `${cps.slice(0, max - 1).join('')}…`;
  }
  ```
- **정수 보장**: 게임의 `kills`·`survivalMs`·`bossScore`는 정수여야 서버 검사(`Number.isInteger`)를 통과한다. 호출하는 쪽(T02 GameOverScene)이 `Math.round`해서 넘긴다. 이 모듈은 받은 값을 그대로 보낸다.
- **`@shared/types` 별칭**: `app/tsconfig.json`의 `"@shared/*": ["../api/src/domain/*"]`, `vite.config.ts`의 alias가 이미 있다. `@shared/scoring`은 이미 쓰고 있다. `@shared/types`는 타입만 import하므로 번들에 아무것도 들어가지 않는다.

### I03. 클라이언트 테스트

- Related Files: `app/test/logic/rankingApi.test.ts` — new

#### Details
- 가짜 fetch 도우미:
  ```ts
  const reply = (status: number, body: unknown, type = 'application/json'): FetchLike =>
    async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': type } });
  ```
- 케이스:
  1. `fetchLeaderboard`: 200 + 올바른 본문(`top` 2개, `me` 1개) → 그대로 반환.
  2. 200 + `text/html`(`'<!doctype html>'`, 로컬 Vite) → `null`.
  3. 401, 500 → `null`.
  4. fetch가 throw(`async () => { throw new TypeError('offline'); }`) → `null`.
  5. 모양이 틀린 본문(`{ top: [{ rank: 1 }] , me: null }`) → `null`.
  6. `submitRun`:
     - 가짜 fetch가 받은 `url`·`init`을 저장한다.
     - 검사: `init.method === 'POST'`, `url === '/api/scores'`, `JSON.parse(init.body)`가 `{ kills: 3, survivalMs: 12500, bossScore: 5000 }`.
     - 200 응답 `{ score: 5123, best: {...}, isNewBest: true, rank: 2 }` → 반환값의 `rank`는 2다.
  7. `submitRun`에 bossScore가 없으면 본문에 `bossScore: 0`.
  8. `shortName('김용', 8) === '김용'`, `shortName('가나다라마바사아자', 8) === '가나다라마바사…'`(8 code point = 7글자 + …).

## Acceptance Criteria
- [ ] API가 `bossScore`를 반영해 점수를 계산한다(새 테스트 통과, 기존 API 테스트 모두 통과).
- [ ] `rankingApi.ts`가 성공 시 파싱된 값을, 모든 실패에서 `null`을 돌려준다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix api test && npm --prefix api run build` — 통과.
- `cd app && npx tsc --noEmit && npx vitest run` — 통과(기존 404 + 새 테스트).

## Commit Message
```text
feat(ranking): count the boss score on the server, add the game's ranking client

Plan: 2026-12-21-azure-entra-deploy
Phase: P01-azure-entra-deploy
Task: T01-ranking-client

- POST /api/scores now forwards bossScore, so the stored score matches the
  game-over score
- logic/rankingApi.ts: leaderboard fetch and run submission with an injected
  fetch; any failure (no API in local Vite, 401, 5xx, offline, timeout) is null
```

## 실행 중 바뀐 점
- 청사진대로 구현. 테스트에 '필드가 빠진 응답 → null', '8글자 정확히는 자르지 않음' 케이스를 더했다.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 3f7ffaf
