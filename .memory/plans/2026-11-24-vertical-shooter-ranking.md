# Plan: 사내 2D 종스크롤 슈팅 게임 + Entra ID 랭킹

- Decisions: [2026-11-24-vertical-shooter-ranking](../decisions/2026-11-24-vertical-shooter-ranking.md)

## Goal
회사 Entra ID 로그인 사용자만 접근할 수 있는 브라우저용 세로형 2D 슈팅 게임(Phaser 3 + TS)과, 개인 최고 기록 기반 Top 10 랭킹 API(Azure Functions + Table Storage)를 **로컬 환경(SWA CLI 인증 에뮬레이터 + Azurite)** 에서 끝까지 동작시킨다.

측정 가능한 완료 기준:
- `npm run dev` 한 번으로 Azurite·Functions·Vite·SWA 에뮬레이터가 뜨고 `http://localhost:4280` 접속 시 로그인 → 타이틀 → 플레이 → 게임오버 → 점수 저장 → Top 10 + 내 순위 표시까지 동작
- `score = kills + floor(survivalMs/1000) × 10` 이 서버·클라이언트에서 동일 모듈로 계산됨
- `npm test` (api + app Vitest) 전부 통과, `npm run build` (api tsc + app vite build) 성공

## 게임 내 타이틀
- 게임 표시명은 **`SKY ADVENTURE`** (사용자 지정, D21). 저장소명 Dragon_Flight 와 무관. `app/src/config/constants.ts` 의 `GAME_TITLE` 이 단일 정의.

## 로컬 실행 환경 (D22)
- 모든 npm/node/func 명령은 `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"` 적용 셸에서 실행(Node 22.23.5 / npm 10.9.9, Homebrew keg-only). Functions Core Tools 4.17.0 동작 확인 완료.

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done` ✅ | 루트/API 스캐폴드, 점수·랭킹·인증 도메인, Table Storage 저장소, HTTP Functions | [P01](../phases/2026-11-24-vertical-shooter-ranking/P01-backend-api/phase.md) |
| P02 | `in_progress` 🔵 | Phaser 클라이언트 스캐폴드, 게임 규칙 로직, 플레이 씬, 파워업/HUD/일시정지, 랭킹 UI·점수 제출 | [P02](../phases/2026-11-24-vertical-shooter-ranking/P02-game-client/phase.md) |
