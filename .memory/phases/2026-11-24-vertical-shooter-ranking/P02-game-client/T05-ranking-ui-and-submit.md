# Task: T05 랭킹 UI · 점수 제출 · 미전송 기록 복구

## Status: done

## Goal
게임오버 시 결과를 `POST /api/scores` 로 제출해 'NEW BEST'·내 순위를 보여주고, 타이틀/게임오버 화면에 Top 10 + 내 기록 랭킹을 표시한다. 네트워크·서버 오류는 R 키 재제출, 세션 만료(401/리다이렉트)는 결과를 `sessionStorage` 에 보관 후 L 키로 재로그인 → 복귀 시 자동 제출한다.

## Decision Summary
- D07: Top 10(순위·이름·점수·처치·생존) + 내 최고기록/순위, 타이틀·게임오버 양쪽, 신기록 시 'NEW BEST'.
- D15: 실패 시 메시지 + 재제출, 401 은 sessionStorage 보관 → 재로그인 → 자동 제출 후 삭제.
- D12: 메뉴 조작도 키보드(Enter/ESC/R/L).
- `staticwebapp.config.json` 의 `/*` 인증 + 401→302 설정 때문에, 배포 환경에서 세션 만료된 `fetch` 는 401 이 아니라 **로그인 페이지로의 리다이렉트**가 된다(외부 도메인이면 CORS 로 TypeError). 그래서 `redirect: 'manual'` 로 받아 `opaqueredirect` 를 세션 만료로 판정한다.

## Implementation

### I01. API 클라이언트

- Related Files:
  - `app/src/net/apiClient.ts` :: `ApiFailureReason`, `ApiResult`, `fetchLeaderboard`, `submitScore`, `classifyResponse`, `LOGIN_URL`, `redirectToLogin`; new
  - `app/test/net/apiClient.test.ts` :: — fetch 스텁 테스트; new

#### Details
- **Signatures & Types**:
  ```ts
  import type { GameResult } from '@shared/scoring';
  import type { LeaderboardResponse, SubmitScoreResponse } from '@shared/types';

  export type ApiFailureReason = 'UNAUTHENTICATED' | 'NETWORK' | 'SERVER';
  export type ApiResult<T> = { ok: true; data: T } | { ok: false; reason: ApiFailureReason };

  export const LOGIN_URL = '/.auth/login/aad?post_login_redirect_uri=/';

  export function classifyResponse(res: Response): ApiFailureReason | null; // null = 성공(2xx)
  export function fetchLeaderboard(fetchFn?: typeof fetch): Promise<ApiResult<LeaderboardResponse>>;
  export function submitScore(result: GameResult, fetchFn?: typeof fetch): Promise<ApiResult<SubmitScoreResponse>>;
  export function redirectToLogin(): void; // window.location.assign(LOGIN_URL)
  ```
  - `fetchFn` 기본값 `(...a) => fetch(...a)` — **`fetch` 를 그대로 기본값으로 넣지 말 것**(일부 브라우저에서 `this` 바인딩 오류 "Illegal invocation").
- **Execution Flow**:
  1. 공통 요청 옵션: `{ credentials: 'same-origin', redirect: 'manual', headers: { Accept: 'application/json' } }`. 제출은 `method: 'POST'`, `headers['Content-Type'] = 'application/json'`, `body: JSON.stringify({ kills, survivalMs })` (이름·ID 등 다른 필드 금지).
  2. `fetchFn` 이 throw → `{ ok: false, reason: 'NETWORK' }`.
  3. `classifyResponse`: `res.type === 'opaqueredirect' || res.status === 0 || res.status === 401 || res.status === 302` → `'UNAUTHENTICATED'`; `res.ok` → `null`; 그 외 → `'SERVER'`.
  4. 성공 시 `await res.json()` — JSON 파싱 실패(로그인 HTML 이 200 으로 온 경우 등)는 `'UNAUTHENTICATED'` 로 처리(SWA 에뮬레이터가 로그인 페이지를 200 으로 줄 수 있음). `content-type` 이 `application/json` 을 포함하지 않아도 동일하게 `'UNAUTHENTICATED'`.
- **테스트** (`fetchFn` 에 `vi.fn` 으로 `new Response(...)` 반환):
  - 200 JSON → ok + data
  - 401 → UNAUTHENTICATED; 500 → SERVER; 400 → SERVER
  - `Response.error()`(status 0) → UNAUTHENTICATED. 이유: `redirect: 'manual'` 의 `opaqueredirect` 응답도 status 0 이고, 실제 네트워크 단절은 fetch 가 throw 하므로(→ NETWORK) status 0 응답은 리다이렉트로 간주한다. 테스트 이름에 이 의도를 명시
  - 200 이지만 `text/html` 본문 → UNAUTHENTICATED
  - fetchFn reject(TypeError) → NETWORK
  - submitScore 가 보낸 body 가 정확히 `{"kills":3,"survivalMs":1200}` 이고 method POST, redirect manual

### I02. 미전송 기록 보관소

- Related Files:
  - `app/src/net/pendingResult.ts` :: `PENDING_KEY`, `createPendingStore`, `PendingStore`; new
  - `app/test/net/pendingResult.test.ts` :: — 가짜 Storage 테스트; new

#### Details
- ```ts
  import { isValidGameResult, type GameResult } from '@shared/scoring';

  export const PENDING_KEY = 'skyadventure.pendingResult';

  export interface PendingStore {
    save(result: GameResult): void;
    load(): GameResult | null;
    clear(): void;
  }

  type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  export function createPendingStore(storage?: StorageLike | null): PendingStore;
  ```
  - 기본 storage: `try { return window.sessionStorage } catch { return null }` (사생활 보호 모드·차단 시 접근 자체가 throw).
  - 모든 메서드 내부 `try/catch` — 실패 시 save/clear 는 조용히 무시, load 는 `null`.
  - `save` 는 `{ kills, survivalMs }` 만 JSON 저장. `load` 는 `JSON.parse` 후 `isValidGameResult` 통과 시에만 반환, 아니면 `clear()` 후 `null`.
- **테스트**: save→load 왕복; 손상 JSON → null + 키 제거됨; 유효하지 않은 값(`{kills:-1}`) → null; storage null → save 무시·load null; setItem throw → 예외 전파 없음.

### I03. 랭킹 뷰

- Related Files:
  - `app/src/ui/LeaderboardView.ts` :: `LeaderboardView` — Top 10 + 내 기록 렌더링; new

#### Details
- ```ts
  export class LeaderboardView {
    constructor(scene: Phaser.Scene, x: number, y: number, width: number); // 좌상단 기준
    showLoading(): void;                         // '랭킹 불러오는 중…'
    showError(message: string): void;            // COLORS.danger
    render(data: LeaderboardResponse): void;
    destroy(): void;
  }
  ```
  - 내부 `Phaser.GameObjects.Container` 하나에 모든 텍스트를 담고, `render`/`show*` 호출 시 `container.removeAll(true)` 후 다시 그림.
  - 행 높이 24px, 폰트 16px(`FONT_FAMILY`). 열(x 는 컨테이너 기준): 순위 `0`(origin 0), 이름 `36`(origin 0, `Array.from(name).slice(0, 8).join('')` + 초과 시 `'…'`), 점수 `width-150`(origin 1,0), 처치 `width-80`(origin 1,0), 생존 `width`(origin 1,0, `formatClock(survivalMs)`).
  - 헤더 행 `순위 / 이름 / 점수 / 처치 / 생존`(`COLORS.muted`), 1~3위는 `COLORS.accent`.
  - `top` 이 비면 `'아직 기록이 없습니다. 첫 기록의 주인공이 되어보세요!'`.
  - 구분선(1px `0x455a64`) 아래 내 기록: `me` 있으면 `내 순위 #{rank}  {score}점  처치 {kills}  {mm:ss}`, 없으면 `'내 기록 없음'`.
  - `destroy()` 는 컨테이너 destroy. 씬 SHUTDOWN 시 Phaser 가 자동 정리하므로 명시 호출은 선택.

### I04. TitleScene 완성

- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `TitleScene` — modify

#### Details
- `create()` 순서:
  1. **미전송 기록 우선 처리**: `const pending = createPendingStore().load(); if (pending) { this.scene.start(SceneKeys.GameOver, { ...pending, fromPending: true }); return; }` — 재로그인 후 루트(`/`)로 돌아오면 Boot → Title 을 거치므로 여기서 가로챈다.
  2. 기존 타이틀 텍스트(y=120), 시작 안내(y=200, Enter/Space), 조작 안내(y=232).
  3. `const board = new LeaderboardView(this, 20, 290, GAME_WIDTH - 40); board.showLoading();`
  4. `fetchLeaderboard().then(r => { if (!this.scene.isActive()) return; ... })` — 씬이 이미 떠났으면 무시(파괴된 텍스트에 접근하는 오류 방지). 성공 → `board.render(r.data)`. `UNAUTHENTICATED` → `board.showError('로그인이 만료되었습니다. L 키로 다시 로그인')` + `kb.once('keydown-L', redirectToLogin)`. `NETWORK`/`SERVER` → `board.showError('랭킹을 불러오지 못했습니다.')`.
  5. Enter/Space 시작(T03 의 `started` 가드 유지).

### I05. GameOverScene 완성

- Related Files:
  - `app/src/scenes/GameOverScene.ts` :: `GameOverScene` — modify

#### Details
- **상태 필드**(초기화는 `init`): `result: GameResult`, `fromPending: boolean`, `submitState: 'idle' | 'submitting' | 'done' | 'failed' | 'unauthenticated'`.
- **레이아웃**: `GAME OVER`(y=80, 44px, `COLORS.danger`) / `처치 {kills}   생존 {mm:ss.d}`(y=140) / `점수 {calculateScore(...)}`(y=175, 30px bold) / `bestText`(y=215, `COLORS.accent`, 처음엔 빈 문자열) / `statusText`(y=245, 16px) / `LeaderboardView(20, 280, GAME_WIDTH-40)` / 하단 안내(y=GAME_HEIGHT-40) `'Enter: 다시 하기   ESC: 타이틀'`. `fromPending` 이면 상단에 `'로그인 전 기록을 저장합니다'` 보조 문구.
- **`submit()` 흐름**:
  1. `if (submitState === 'submitting' || submitState === 'done') return;` → `submitState = 'submitting'`, statusText `'기록 저장 중…'`, `board.showLoading()`.
  2. `const r = await submitScore(this.result);` → `if (!this.scene.isActive()) return;`
  3. 성공: `submitState = 'done'`; `pendingStore.clear()`; `r.data.isNewBest` 이면 bestText `'NEW BEST!'` + `tweens.add({ targets: bestText, alpha: 0.2, yoyo: true, repeat: -1, duration: 400 })`, 아니면 bestText `` `최고 기록 ${best.score}점` ``; statusText `` `내 순위 #${rank}` ``. 이어서 `fetchLeaderboard()` → 성공 시 `board.render`, 실패 시 `board.showError('랭킹을 불러오지 못했습니다.')` (제출 자체는 성공이므로 재제출 유도 금지).
  4. `UNAUTHENTICATED`: `submitState = 'unauthenticated'`; `pendingStore.save(this.result)`; statusText `'로그인이 만료되었습니다. L: 다시 로그인 (기록은 보관됨)'`; `board.showError('로그인 후 기록이 자동 저장됩니다.')`.
  5. `NETWORK`/`SERVER`: `submitState = 'failed'`; statusText `` `저장 실패(${reason === 'NETWORK' ? '네트워크' : '서버'} 오류). R: 다시 제출` ``.
- **키 바인딩**(`create()` 에서 `on` 으로 등록, 상태로 분기):
  - `R`: `submitState === 'failed'` 일 때만 `submit()`.
  - `L`: `submitState === 'unauthenticated'` 일 때만 `redirectToLogin()`.
  - `Enter`: `submitState !== 'submitting'` 일 때 `scene.start(SceneKeys.Game)`. (제출 중 이탈 시 응답 콜백이 파괴된 씬을 건드리는 문제를 원천 차단)
  - `ESC`: 같은 조건으로 `scene.start(SceneKeys.Title)`.
  - `failed` 상태에서 Enter/ESC 로 떠나면 결과는 버려짐(D15 범위: 401 만 보관). statusText 에 이 사실을 `'(나가면 이 기록은 저장되지 않습니다)'` 로 함께 표시.
- `create()` 마지막에 `void this.submit();`
- `kb.once` 대신 `kb.on` 을 쓰는 이유: R 재시도처럼 여러 번 눌러야 하는 키가 있고, 씬 전환 시 입력 플러그인이 씬 단위로 정리되므로 누적 없음.

## Execution Notes (2026-11-25)
- 청사진 대비 보강: Title/GameOver 의 비동기 응답 처리에 `visit` 카운터를 추가. 같은 씬 인스턴스가 재사용되므로 `scene.isActive()` 만으로는 "이전 방문의 늦은 응답이 새 화면을 덮어쓰는" 경우를 막지 못함.
- 서버 오류 시나리오는 Azurite 를 끄는 대신 브라우저에서 `/api/scores` 를 500 으로 가로채 검증(루트 `dev` 는 `concurrently -k` 라 Azurite 종료 시 전체 스택이 함께 내려감). 서버 측 500 경로는 P01-T04 핸들러 테스트가 담당.
- SWA 에뮬레이터 경유 브라우저 자동 검증 14개 통과: 타이틀 랭킹, 첫 기록 NEW BEST/#1, 낮은 점수 시 최고기록 유지, 2인 순위·UI=API 일치, 서버 오류→R 재제출, 네트워크 오류, 세션 만료→결과 보관→L 로그인→복귀 시 자동 제출·보관값 삭제, 페이지 오류 없음.

## Acceptance Criteria
- [ ] 게임오버 직후 서버 저장 → 첫 기록/갱신 시 'NEW BEST!' 깜빡임, 아니면 '최고 기록 N점', '내 순위 #N' 표시
- [ ] 타이틀·게임오버에 Top 10(1~3위 강조) + 내 순위가 서버 데이터와 일치
- [ ] Azurite 를 끈 상태(`dev:storage` 종료)에서 게임오버 → '서버 오류' + R 재제출 → Azurite 재기동 후 R → 성공
- [ ] SWA 에뮬레이터에서 `/.auth/logout` 후 게임 탭으로 돌아가 게임오버 → '로그인이 만료' + L → 로그인 → 타이틀을 거쳐 자동으로 결과 화면에서 저장 성공, sessionStorage 의 `skyadventure.pendingResult` 삭제됨
- [ ] 두 명(에뮬레이터에서 다른 oid claim)으로 플레이 시 랭킹에 두 이름이 점수순 표시

## Validation
- `npm --prefix app test` — apiClient/pendingResult 포함 전체 PASS
- `npm test` && `npm run build` (루트) — api + app 모두 성공
- `npm run dev` → `http://localhost:4280` 에서 위 Acceptance 시나리오 수동 확인 (Claims 예: `[{"typ":"name","val":"테스터A"},{"typ":"oid","val":"oid-a"}]`, 두 번째 사용자는 `oid-b`)
- 세션 만료 시나리오: 브라우저에서 `http://localhost:4280/.auth/logout` 을 **다른 탭**에서 열어 로그아웃 → 기존 게임 탭에서 사망

## Commit Message
```text
feat(app): submit scores and show top 10 leaderboard with recovery

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P02-game-client
Task: T05-ranking-ui-and-submit

- add API client detecting session expiry via manual redirect handling
- keep unsent results in sessionStorage across re-login and auto-submit
- render top 10 with my rank on title and game over, NEW BEST highlight
- ignore late responses from a previous visit of a reused scene
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
