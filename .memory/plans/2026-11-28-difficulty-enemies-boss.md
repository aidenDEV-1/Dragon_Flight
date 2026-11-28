# Plan: 난이도 곡선 · 적 유형 · 보스 · 파워업 · 궁극기

- Decisions: [2026-11-28-difficulty-enemies-boss](../decisions/2026-11-28-difficulty-enemies-boss.md)
- Branch: `feat/sky-adventure` (base commit `39e537d` — 로컬 전용 최고기록 모드)

## Goal
3분 주기 난이도 곡선(75초 보스, 135초 숨 고르기, 주기 반복 강화) 위에서 적 5종(일반·돌진·저격·방어·지뢰), 보스 2종(포격함·요새, Phase 1/2/Final, 최상단 체력 바), 무기 20단계 + 파워업 3종(P·S·H), 궁극기(Space)를 **로컬(브라우저 단독, `npm run dev`)** 에서 완성한다.

측정 가능한 완료 기준:
- `npm --prefix app test` / `npm --prefix app run typecheck` / `npm --prefix app run build` 통과
- 브라우저 자동 확인(playwright-core + 설치된 Chrome, 개발 모드 `window.__SKY_GAME__` 훅)에서: 압박 값이 그래프와 일치, 75초 보스 등장·체력 바 감소·페이즈 전환·처치 시 처치 수 +5000, 적 5종 등장, 무기 Lv20 패턴, 궁극기 동작, 60 FPS 유지

## Scope Out (사용자 지시)
- **랭킹·로그인·서버(API)는 이번 계획에서 고려하지 않는다.** 배포 단계에서 별도로 진행. `api/` 코드는 건드리지 않는다.

## 실행 환경
- 모든 명령은 `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"` 적용 셸에서 실행.
- 개발 서버: `npm run dev` → `http://localhost:5180` (Vite 단독, 로그인 없음).

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `in_progress` | 난이도·무기·파워업·궁극기·적 5종·보스 2종을 클라이언트에 구현 | [P01](../phases/2026-11-28-difficulty-enemies-boss/P01-combat-expansion/phase.md) |
