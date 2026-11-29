# Task: T06 랭킹 실명 표시 (userDetailsClaim)

## Status: done

## Goal
랭킹에 Entra 실명만 보이게 한다. SWA 가 API 로 넘기는 `x-ms-client-principal` 에서 claims 를 제거하므로(MicrosoftDocs issue 86803), 기존 구현은 `userDetails`(이메일/UPN)를 표시하고 있었다.

## Decision Summary
- D04 Resolved(2026-11-25): `azureActiveDirectory.userDetailsClaim = "name"` 으로 SWA 가 `userDetails` 에 실명을 채우게 한다. 사용자 선택 (c) `rolesSource` 대비 결과 동일, 추가 함수/테이블 없음, 위조 불가.
- 이메일 노출 금지 안전장치: 이름 후보에 `@` 포함 시 `FALLBACK_NAME`('알 수 없음').

## Implementation

### I01. SWA 설정
- Related Files:
  - `app/staticwebapp.config.json` :: `auth.identityProviders.azureActiveDirectory.userDetailsClaim` — `"name"` 추가; modify

### I02. 이름 해석
- Related Files:
  - `api/src/auth/principal.ts` :: `looksLikeEmail`, `parseClientPrincipal` — name 클레임 → userDetails 순으로 후보를 고르되 `@` 포함 후보는 제외; modify
  - `api/test/auth/principal.test.ts` — userDetails 실명 사용, 이메일 userDetails → '알 수 없음', 이메일 name 클레임 무시 케이스; modify

## Acceptance Criteria
- [x] userDetails 가 실명이면 랭킹에 실명 표시
- [x] 이메일/UPN 은 어떤 경로로도 랭킹 응답에 나타나지 않음
- [ ] (배포 후) 실제 Entra 로그인에서 실명 표시 확인

## Validation
- `npm --prefix api test` — 58 PASS
- SWA 에뮬레이터 브라우저 검증: Username '홍길동' → 랭킹 '홍길동', Username 'kim.chulsoo@contoso.com' → '알 수 없음', 응답 JSON 에 '@' 없음

## Commit Message
```text
feat(auth): show Entra real names only on the leaderboard

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P02-game-client
Task: T06-real-name-display

- set userDetailsClaim to name so SWA passes the display name to the API
- never display email/UPN values; fall back to a placeholder instead
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 8e2a661
