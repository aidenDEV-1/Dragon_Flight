# Task: T04 HTTP Functions (`POST /api/scores`, `GET /api/leaderboard`)

## Status: pending

## Goal
T02/T03 의 규칙·서비스를 Azure Functions v4 HTTP 트리거 두 개로 노출하고, 인증 헤더 누락(401)·잘못된 본문(400)·내부 오류(500) 를 계약대로 응답한다. Azurite + `func start` 로컬 실행에서 실제 Table 에 기록이 저장·조회되는 것까지 확인한다.

## Decision Summary
- D18: `POST /api/scores` body `{kills, survivalMs}` → `SubmitScoreResponse`; `GET /api/leaderboard` → `LeaderboardResponse`. 사용자 정보는 `x-ms-client-principal` 헤더에서만.
- D08: 형식 검사만(400). 치트 검증 없음.
- 핸들러(로직)와 등록(`app.http`)을 **파일 분리**: 테스트에서 핸들러만 import 해 `app.http` 부수효과(런타임 미검출 경고)를 피한다.

## Implementation

### I01. 공용 응답 헬퍼

- Related Files:
  - `api/src/handlers/http.ts` :: `json`, `errorResponse`, `CLIENT_PRINCIPAL_HEADER` — 응답 생성 유틸; new

#### Details
- **Signatures & Types**:
  ```ts
  import type { HttpResponseInit } from '@azure/functions';
  import type { ApiErrorCode } from '../domain/types';

  export const CLIENT_PRINCIPAL_HEADER = 'x-ms-client-principal';

  export function json(status: number, body: unknown): HttpResponseInit {
    return { status, jsonBody: body, headers: { 'Cache-Control': 'no-store' } };
  }
  export function errorResponse(status: 400 | 401 | 500, code: ApiErrorCode): HttpResponseInit {
    return json(status, { error: code });
  }
  ```
  - `Cache-Control: no-store` 이유: 랭킹/개인 기록은 사용자별 응답이라 프록시·브라우저 캐시 금지.

### I02. 핸들러 (테스트 대상)

- Related Files:
  - `api/src/handlers/submitScoreHandler.ts` :: `createSubmitScoreHandler` — 점수 제출; new
  - `api/src/handlers/leaderboardHandler.ts` :: `createLeaderboardHandler` — 랭킹 조회; new

#### Details
- **Signatures & Types**:
  ```ts
  import type { HttpHandler, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
  import type { BestScoreRepository } from '../storage/bestScoreRepository';

  export function createSubmitScoreHandler(
    getRepo: () => BestScoreRepository,
    now: () => Date = () => new Date(),
  ): HttpHandler;

  export function createLeaderboardHandler(getRepo: () => BestScoreRepository): HttpHandler;
  ```
- **submitScore Execution Flow**:
  1. `user = parseClientPrincipal(request.headers.get(CLIENT_PRINCIPAL_HEADER))` → `null` 이면 `errorResponse(401, 'UNAUTHENTICATED')`.
  2. `let body: unknown; try { body = await request.json(); } catch { return errorResponse(400, 'INVALID_JSON'); }`
  3. `!isValidGameResult(body)` → `errorResponse(400, 'INVALID_RESULT')`.
  4. `try { const res = await submitScore(getRepo(), user, { kills: body.kills, survivalMs: body.survivalMs }, now()); return json(200, res); }` — body 의 다른 필드(name 등)는 **절대 전달하지 않음**.
  5. `catch (err) { context.error('submitScore failed', err); return errorResponse(500, 'INTERNAL'); }` — `getRepo()` 자체의 throw(연결 문자열 누락)도 이 try 안에서 잡히도록 `getRepo()` 호출을 try 내부에 둔다. 오류 메시지/스택을 응답에 넣지 않는다.
  6. `context.log` 로 `oid` 와 `score` 만 info 로그(이름·이메일은 로그 금지).
- **leaderboard Execution Flow**:
  1. 인증 동일(401).
  2. `try { const records = await getRepo().listAll(); return json(200, buildLeaderboard(records, user.oid)); } catch (err) { context.error('leaderboard failed', err); return errorResponse(500, 'INTERNAL'); }`

### I03. Functions 등록

- Related Files:
  - `api/src/functions/scores.ts` :: — `app.http('submitScore', ...)`; new
  - `api/src/functions/leaderboard.ts` :: — `app.http('leaderboard', ...)`; new

#### Details
- ```ts
  // scores.ts
  import { app } from '@azure/functions';
  import { createSubmitScoreHandler } from '../handlers/submitScoreHandler';
  import { getBestScoreRepository } from '../storage/tableBestScoreRepository';

  app.http('submitScore', {
    methods: ['POST'],
    authLevel: 'anonymous',   // 인증은 SWA 가 담당. function key 쓰면 SWA 프록시 호출이 401 됨
    route: 'scores',          // SWA 가 /api 접두어를 붙여 /api/scores
    handler: createSubmitScoreHandler(getBestScoreRepository),
  });
  ```
- `leaderboard.ts` 동일 패턴: `methods: ['GET']`, `route: 'leaderboard'`, 이름 `'leaderboard'`.
- `host.json` 에 `extensions.http.routePrefix` 를 **넣지 않는다**(기본 `api` 유지 — SWA 는 `/api/*` 를 그대로 전달).

### I04. 핸들러 테스트

- Related Files:
  - `api/test/handlers/handlers.test.ts` :: — 실제 `HttpRequest`/`InvocationContext` + InMemory 저장소; new

#### Details
- 요청 생성:
  ```ts
  import { HttpRequest, InvocationContext } from '@azure/functions';
  const principal = (oid: string, name: string) => Buffer.from(JSON.stringify({
    identityProvider: 'aad', userId: 'swa-' + oid, userDetails: name + '@contoso.com',
    userRoles: ['anonymous', 'authenticated'],
    claims: [{ typ: 'oid', val: oid }, { typ: 'name', val: name }],
  })).toString('base64');
  const post = (body: string, headers: Record<string, string> = {}) =>
    new HttpRequest({ url: 'http://localhost/api/scores', method: 'POST', headers, body: { string: body } });
  ```
- 케이스:
  - 헤더 없음 → 401 `{error:'UNAUTHENTICATED'}` (POST, GET 둘 다)
  - 본문 `'not json'` → 400 `INVALID_JSON`
  - `{"kills":-1,"survivalMs":0}` → 400 `INVALID_RESULT`
  - 정상 `{"kills":3,"survivalMs":12500}` → 200, `score === 123`, `isNewBest === true`, `rank === 1`
  - 본문에 `"name":"해커"` 를 넣어도 저장 name 은 헤더의 name
  - 두 사용자 제출 후 GET → `top` 2개 정렬, `me` 는 요청자, 응답 JSON 에 `oid` 문자열 미포함(`JSON.stringify(res.jsonBody)` 에 oid 값이 없음)
  - `getRepo` 가 throw → 500 `INTERNAL`, 응답에 오류 메시지 없음
  - 모든 응답 `headers['Cache-Control'] === 'no-store'`

## Acceptance Criteria
- [ ] 핸들러 테스트 전부 통과
- [ ] `func start` 로 두 함수가 `/api/scores`(POST), `/api/leaderboard`(GET) 로 로드됨
- [ ] Azurite 대상 수동 호출에서 저장 → 조회가 동작하고, 헤더 없는 호출은 401

## Validation
- `npm --prefix api test` — 전체 PASS
- `npm --prefix api run build` — 오류 없음
- 로컬 통합 (Node 22, `cp api/local.settings.sample.json api/local.settings.json` 선행):
  1. 터미널 A: `npm run dev:storage`
  2. 터미널 B: `npm run dev:api` — 로그에 `submitScore: [POST] http://localhost:7071/api/scores`, `leaderboard: [GET] http://localhost:7071/api/leaderboard` 출력
  3. 터미널 C:
     ```bash
     P=$(printf '%s' '{"identityProvider":"aad","userId":"u1","userDetails":"tester","userRoles":["anonymous","authenticated"],"claims":[{"typ":"oid","val":"oid-1"},{"typ":"name","val":"테스터"}]}' | base64)
     curl -s -X POST localhost:7071/api/scores -H "x-ms-client-principal: $P" -H 'content-type: application/json' -d '{"kills":7,"survivalMs":30500}'
     # 기대: {"score":307,"best":{...},"isNewBest":true,"rank":1}
     curl -s localhost:7071/api/leaderboard -H "x-ms-client-principal: $P"
     # 기대: top[0].name == "테스터", me.rank == 1
     curl -s -o /dev/null -w '%{http_code}\n' localhost:7071/api/leaderboard
     # 기대: 401
     ```
  4. 확인 후 터미널 A/B 종료. `.azurite/` 는 gitignore 대상인지 `git status` 로 확인.

## Commit Message
```text
feat(api): expose score submission and leaderboard HTTP functions

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P01-backend-api
Task: T04-http-functions

- add POST /api/scores and GET /api/leaderboard v4 HTTP triggers
- return 401/400/500 error codes per contract with no-store caching
- separate handler factories from registration for unit testing
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
