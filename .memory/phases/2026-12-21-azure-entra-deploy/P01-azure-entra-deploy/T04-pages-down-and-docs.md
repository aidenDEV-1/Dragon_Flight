# Task: T04 공개 GitHub Pages 내리기 + 배포 문서

## Status: done

## Goal
- **Pages 내리기**: 누구나 접속하던 `https://aidendev-1.github.io/Dragon_Flight/`를 내리고, main push 때 다시 게시되지 않게 한다.
- **README 갱신**: "로컬 전용 모드 / GitHub Pages 게시" 설명을 회사 Azure 배포 절차로 바꾼다. 나중에 사용자(또는 다른 사람)가 README만 보고 대상 테넌트에 배포할 수 있게 한다.

## Decision Summary
- D02: 워크플로를 삭제하고 Pages 게시를 끈다. 저장소 공개 여부(PUBLIC)는 이번 범위가 아니다.
- D07: 실제 배포는 비용 승인 뒤 사용자가 한다. 문서에 순서를 적는다.

## Implementation

### I01. Pages 워크플로 삭제와 게시 끄기
- Related Files:
  - `.github/workflows/pages.yml` — delete(`git rm`)
  - `app/vite.config.ts` :: `base` 주석 — modify(주석만)
- 순서:
  1. `git rm .github/workflows/pages.yml`
  2. 게시 끄기(외부 작업, 사용자가 D02에서 승인):
     ```bash
     gh api -X DELETE repos/aidenDEV-1/Dragon_Flight/pages
     gh api repos/aidenDEV-1/Dragon_Flight/pages 2>&1 | head -2   # 기대: 404 Not Found
     ```
     워크플로 삭제 커밋은 push 전까지 원격에 남아 있다. 하지만 Pages가 꺼져 있으면 그 워크플로의 `deploy-pages` 단계는 실패할 뿐 다시 게시되지 않는다. push는 사용자가 요청할 때만 한다.
  3. `app/vite.config.ts` 주석 `// relative asset URLs: the build also works under a sub-path (GitHub Pages: /Dragon_Flight/)`를 `// relative asset URLs: the build works at any path (Azure Static Web Apps serves it at /)`로 바꾼다. `base: './'` 값은 그대로 둔다.
- `.github/` 폴더에 다른 파일이 없으면 폴더째 사라진다(정상).

### I02. README
- Related Files: `README.md`(루트) — modify
- **바꿀 곳 1**: 33행 근처 "지금은 **로컬 전용 모드**입니다. 최고 기록은 브라우저(localStorage)에만 저장되고, 로그인·서버 랭킹은 배포 단계에서 연결합니다(`api/` 코드는 보존)." → 다음으로 바꾼다:
  > - 로컬 `npm run dev`에는 API가 없어 명예의 전당 '순위' 탭에 "랭킹을 불러올 수 없습니다"가 나옵니다(게임은 정상). 사내 랭킹까지 보려면 `npm run dev:full`(SWA 에뮬레이터 + Functions + Azurite)을 씁니다.
  > - 코인·스킨·상점·'기록' 탭·브라우저 최고 기록은 브라우저(localStorage)에 저장됩니다. 사내 랭킹(직원별 최고 점수)만 서버(Table Storage)에 저장됩니다.
- **바꿀 곳 2**: `## 배포 메모 (아직 범위 밖)` 절 전체를 `## 회사 Azure 배포 (Entra ID 로그인 전용)`으로 바꾼다. 내용:
  ```markdown
  ## 회사 Azure 배포 (Entra ID 로그인 전용)

  회사 테넌트 계정으로 로그인한 사람만 들어올 수 있습니다(Static Web Apps **Standard** + 단일 테넌트 App Registration, 게스트 포함).
  이 Mac에서 빌드해 올리므로 git에 없는 보스 얼굴 그림(`app/src/assets/boss/`)도 함께 배포됩니다. 공개 GitHub Pages 배포는 없앴습니다.

  1. **로그인** — 이 저장소 전용 Azure CLI 프로필(`.azure/`, git 제외)에 저장되어 다른 폴더의 `az` 로그인과 섞이지 않습니다.
     `npm run azure:login -- <테넌트 ID 또는 도메인> [구독]`
  2. **셋업(처음 한 번, 다시 해도 안전)** — 리소스 그룹·Storage·SWA(Standard, 월 약 9달러)·App Registration·secret·앱 설정을 만듭니다.
     `npm run azure:setup` (확인 질문에 y. 기본 이름: `dragonflight-rg`, `dragonflight-swa`, SWA 지역 eastasia, Storage koreacentral — `AZ_RG=… AZ_SWA_NAME=…` 등 환경 변수로 변경)
  3. **배포(매번)** — 게임·API를 빌드해 `.deploy/`에 모으고, 테넌트 ID를 배포본 설정에만 넣어 올립니다.
     `npm run deploy` (빌드·스테이징만 확인: `npm run deploy:dry`)
  4. 출력된 `https://<이름>.azurestaticapps.net`에 회사 계정으로 접속 → 게임 한 판 → 명예의 전당 '순위'에 실명이 보이는지 확인.

  - 이 폴더의 VS Code 터미널은 `.vscode/settings.json`으로 `AZURE_CONFIG_DIR=.azure`를 씁니다(새로 연 터미널부터). VS Code Azure 확장(사이드바)은 폴더별로 나뉘지 않지만 배포에는 쓰지 않습니다.
  - `App Registration을 만들 권한이 없습니다`: 테넌트 관리자에게 '애플리케이션 개발자' 역할 또는 앱 생성을 요청하세요.
  - 로그인 때 "관리자 승인 필요"가 뜨면 사용자 동의가 막힌 테넌트입니다. 관리자가 Entra 관리 센터 → 엔터프라이즈 애플리케이션 → `Dragon Flight` → 권한 → 관리자 동의를 누르면 됩니다.
  - 랭킹 이름은 `userDetailsClaim: "name"`(Entra 표시 이름)입니다. `알 수 없음`이 보이면 토큰에 `name` 클레임이 없는 것이니 App Registration의 토큰 구성을 확인하세요.
  - secret은 2년 뒤 만료됩니다: `AZ_ROTATE_SECRET=1 npm run azure:setup`.
  - 기록 관리(삭제·초기화)는 Azure Portal / Storage Explorer에서 `BestScores` 테이블을 직접 편집합니다. 점수는 브라우저가 보낸 처치·생존·보스 점수를 서버가 범위 검사 후 다시 계산합니다(위조 방지는 범위 검사까지).
  - 모두 지우기: `az group delete -n dragonflight-rg`(저장소 프로필로: `AZURE_CONFIG_DIR=.azure az group delete …`) + Entra에서 `Dragon Flight` 앱 삭제.
  ```
- **바꿀 곳 3**: 상단 소개의 `app/staticwebapp.config.json` 설명 줄에 "(`<TENANT_ID>`는 배포 때 배포본에만 채움)"을 덧붙인다. `scripts/azure/` 한 줄을 추가한다: "`scripts/azure/` — Azure 로그인·셋업·배포 스크립트".

### I03. 전체 검증과 마무리
- `npm test`(루트: api + app) → `npm run deploy:dry` → `node app/e2e/run-all.mjs`(전체).
- `git status`에 `.azure/`, `.deploy/`, `.claude/`, 보스 그림이 스테이징되지 않았는지 확인한다.

## Acceptance Criteria
- [ ] `.github/workflows/pages.yml`이 없고, `gh api repos/aidenDEV-1/Dragon_Flight/pages`가 404다.
- [ ] README가 로그인 → 셋업 → 배포 순서와 문제 해결을 설명하고, "GitHub Pages로 게시" 문구가 없다(`grep -n "Pages" README.md` 결과 없음 또는 "없앴습니다"만).
- [ ] 루트 `npm test`, `npm run deploy:dry`, 전체 e2e 통과(무작위 체크는 단독 재실행).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm test && npm run deploy:dry && node app/e2e/run-all.mjs`
- `gh api repos/aidenDEV-1/Dragon_Flight/pages` → `Not Found (HTTP 404)`
- `grep -n "Pages\|로컬 전용" README.md`

## Commit Message
```text
chore(deploy): take down the public GitHub Pages site, document the Azure deploy

Plan: 2026-12-21-azure-entra-deploy
Phase: P01-azure-entra-deploy
Task: T04-pages-down-and-docs

- Remove the Pages workflow (publishing turned off in the repo settings);
  the game is served only behind the company Entra login
- README: login -> setup -> deploy, troubleshooting, clean-up
```

## 실행 중 바뀐 점
- README 5행의 '바로 플레이: GitHub Pages 링크'(이제 404)도 회사 배포 안내로 바꿨다. 청사진에 빠져 있던 곳이다.
- Pages 끄기: `gh api -X DELETE …/pages` 성공, 조회 404, `https://aidendev-1.github.io/Dragon_Flight/` 404를 확인했다.
- 전체 e2e: boss-waxball "hits throw short wax chips"(조각 수명 안에 확인하지 못함), dash "no dash during cooldown"이 무작위로 실패했다. 단독 재실행에서 통과와 실패가 섞였다. 이번 변경과 무관(요청 밖 발견으로 보고).

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 543cc73
