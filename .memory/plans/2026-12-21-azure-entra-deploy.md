# Plan: 회사 Azure · Entra ID 전용 배포 + 사내 랭킹

## Goal
- **접속**: 대상 회사 테넌트의 구성원만 Entra 로그인 뒤 게임을 할 수 있다(Azure Static Web Apps Standard + 단일 테넌트 App Registration).
- **사내 랭킹**: 판이 끝나면 점수가 서버(Table Storage)에 저장된다. 명예의 전당 '순위' 탭에 사내 상위 7명(실명)과 내 순위가 나온다.
- **배포 방식**: 이 Mac에서 빌드해 보스 얼굴 그림을 포함한다. 대상 테넌트로 `npm run azure:login -- <tenant>` 한 뒤 `npm run azure:setup`(한 번)과 `npm run deploy`만 하면 배포된다. Azure 로그인은 이 저장소 전용 프로필(`.azure/`)이라 다른 폴더의 로그인과 섞이지 않는다.
- **공개 사이트**: 공개 GitHub Pages 사이트는 내린다.
- **이번 계획의 끝**: 코드와 스크립트를 준비하고 dry-run까지 검증한다. 실제 리소스 생성·배포는 비용 승인 뒤 사용자가 실행한다(SWA Standard 월 약 9달러).

결정: [2026-12-21-azure-entra-deploy](../decisions/2026-12-21-azure-entra-deploy.md)

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `in_progress` | API bossScore 수정 + 랭킹 클라이언트 → 게임오버 전송·명예의 전당 사내 순위 → Azure 스크립트(로그인·셋업·배포) → Pages 내리기·문서 | [P01](../phases/2026-12-21-azure-entra-deploy/P01-azure-entra-deploy/phase.md) |
