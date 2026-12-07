# Task: T01 GitHub Pages로 링크 플레이

## Status: done

## Goal
`https://aidendev-1.github.io/Dragon_Flight/` 링크만 열면 `git clone`이나 설치 없이 게임을 할 수 있게 한다. `main`에 push하면 자동으로 최신 게임이 게시된다(사용자 요청: "배포 말고 링크만 있으면 내 게임 할 수 있게").

## Decision Summary
- **D01~D04(2026-12-07, [결정 문서](../../../decisions/2026-12-07-play-link.md)):**
  - GitHub Pages와 Actions를 쓴다. 저장소가 공개라 무료다.
  - 클라이언트는 API를 부르지 않으므로 `app/dist` 정적 파일만 게시한다.
  - Vite `base: './'`로 하위 경로(`/Dragon_Flight/`)에서도 동작하게 한다.
  - 게시된 페이지는 누구나 접근할 수 있다(공개).
- `api`(Azure Functions)와 `app/staticwebapp.config.json`(SWA 설정)은 건드리지 않는다.

## Implementation

### I01. 상대 경로 빌드
- Related Files:
  - `app/vite.config.ts` :: `defineConfig`; modify
#### Details
- `defineConfig({ ... })`의 맨 위(`resolve` 앞)에 추가한다.
  ```ts
  // relative asset URLs: the build also works under a sub-path (GitHub Pages: /Dragon_Flight/)
  base: './',
  ```
- 스프라이트는 이미 상대 경로다(`BootScene.preload`: `const base = 'assets/sprites/';`). 그래서 문서 위치 기준으로 `/Dragon_Flight/assets/sprites/...`를 찾는다. 고치지 않는다.
- dev 서버(`npm run dev`, 5180)는 `base: './'`여도 `/`에서 그대로 열린다. e2e의 `BASE_URL`(`http://localhost:5180/`)은 그대로다.

### I02. Pages 워크플로
- Related Files:
  - `.github/workflows/pages.yml`; new
#### Details
- ```yaml
  # Builds the game (app/) and publishes it to GitHub Pages: https://aidendev-1.github.io/Dragon_Flight/
  name: Pages

  on:
    push:
      branches: [main]
      paths:
        - 'app/**'
        - 'api/src/domain/**'
        - '.github/workflows/pages.yml'
    workflow_dispatch:

  permissions:
    contents: read
    pages: write
    id-token: write

  # one deployment at a time; never cancel one that is already publishing
  concurrency:
    group: pages
    cancel-in-progress: false

  jobs:
    build:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v4
        - uses: actions/setup-node@v4
          with:
            node-version-file: .nvmrc
            cache: npm
            cache-dependency-path: app/package-lock.json
        - run: npm ci --prefix app
        - run: npm --prefix app test
        - run: npm --prefix app run build
        - uses: actions/configure-pages@v5
        - uses: actions/upload-pages-artifact@v3
          with:
            path: app/dist

    deploy:
      needs: build
      runs-on: ubuntu-latest
      environment:
        name: github-pages
        url: ${{ steps.deployment.outputs.page_url }}
      steps:
        - id: deployment
          uses: actions/deploy-pages@v4
  ```
- **경로 필터에 `api/src/domain/**`를 넣는 이유:** 앱이 `@shared` 별칭으로 점수 공식(`api/src/domain/scoring.ts`)을 가져다 쓰기 때문이다.
- **루트 의존성은 설치하지 않는다:** 루트 `npm install`은 Azure SWA CLI와 azurite를 설치해 느리다. 앱 빌드에는 `app/node_modules`만 있으면 된다.
  - `api/src/domain`은 import가 없는 순수 TS라 `api/node_modules`도 필요 없다(`app/tsconfig.json`의 `include`에 포함).
- `npm --prefix app test`(vitest)는 게시 전 안전장치로 돌린다. e2e(Chrome 필요)는 돌리지 않는다.

### I03. Pages 활성화 (저장소 설정, 1회)
#### Details
- 현재 Pages는 꺼져 있다(`gh api repos/aidenDEV-1/Dragon_Flight/pages` → 404).
- push **전에** 소스를 GitHub Actions로 켠다.
  ```bash
  gh api -X POST repos/aidenDEV-1/Dragon_Flight/pages -f build_type=workflow
  ```
  - 이미 켜져 있으면(409) 소스만 바꾼다: `gh api -X PUT repos/aidenDEV-1/Dragon_Flight/pages -f build_type=workflow`
  - 확인: `gh api repos/aidenDEV-1/Dragon_Flight/pages --jq '.build_type, .html_url'` → `workflow`, `https://aidendev-1.github.io/Dragon_Flight/`
- 권한 오류(403 등)가 나면 사용자에게 저장소 Settings → Pages → Source: "GitHub Actions"를 직접 켜 달라고 안내하고 멈춘다.

### I04. 로컬 하위 경로 확인 (push 전)
#### Details
1. `npm --prefix app run build`를 실행한다.
2. 하위 경로를 흉내 낸다: scratchpad에 `site/Dragon_Flight/`를 만들고 `app/dist/*`를 복사한다. `python3 -m http.server 8099 --directory <scratchpad>/site`를 백그라운드로 띄운다.
3. playwright-core(설치된 Chrome, `app/e2e/lib.mjs`의 `CHROME_PATH`)로 `http://localhost:8099/Dragon_Flight/`를 연다(스크립트는 scratchpad에 둔다).
   - 응답 상태 ≥ 400인 요청이 0개여야 한다(`page.on('response')`). 특히 `assets/sprites/*.png`와 `assets/*.js`를 확인한다.
   - `pageerror`가 0개여야 한다.
   - 1초 뒤 스크린샷에서 타이틀(`SKY ADVENTURE`)이 보이고, Enter를 누르고 1초 뒤 드래곤 기체가 보여야 한다.
   - 프로덕션 빌드는 `window.__SKY_GAME__`이 없으므로 스크린샷으로 확인한다.
4. 서버를 종료한다.

### I05. 문서
- Related Files:
  - `README.md`; modify
#### Details
- 제목(첫 줄) 바로 아래 소개 문단 다음에 추가한다.
  ```markdown
  **바로 플레이:** https://aidendev-1.github.io/Dragon_Flight/ (설치 없이 브라우저에서 실행, `main`에 push하면 자동 갱신)
  ```
- `## 배포 메모 (아직 범위 밖)` 섹션 맨 앞에 한 줄을 추가한다: `- 게임 화면만 GitHub Pages로 게시한다(.github/workflows/pages.yml). 랭킹·로그인(API)은 아직 범위 밖이다.`

### I06. 게시 확인 (push 후)
#### Details
1. 커밋하고 `git push origin main`을 실행한다.
2. `gh run list --workflow=pages.yml --limit 1`로 실행을 찾고 `gh run watch <id> --exit-status`로 끝날 때까지 기다린다.
3. 실패하면 `gh run view <id> --log-failed`로 원인을 보고 고친 뒤 다시 push한다.
4. 성공하면 I04와 같은 playwright 확인을 실제 주소 `https://aidendev-1.github.io/Dragon_Flight/`에 한다(첫 게시는 1~2분 늦게 반영될 수 있으니 404면 30초 간격으로 몇 번 다시 시도).

## Acceptance Criteria
- [ ] `https://aidendev-1.github.io/Dragon_Flight/`를 열면 타이틀이 뜨고, Enter로 게임이 시작되며, 스프라이트 404가 없다.
- [ ] `main`에 `app/**`이 바뀌어 push되면 Pages 워크플로가 자동으로 실행된다.
- [ ] 로컬 dev·e2e는 그대로 동작한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs effects` — PASS(`base` 변경 뒤 dev 경로 회귀 확인)
- I04 로컬 하위 경로 확인 — 4xx/5xx 0, pageerror 0, 타이틀·기체 스크린샷
- I06 워크플로 성공 + 실제 링크 확인

## Commit Message
```text
feat(pages): publish the game to GitHub Pages so a link is enough to play

Plan: 2026-12-07-play-link
Phase: P01-play-link
Task: T01-github-pages

- vite base './' so the build runs under /Dragon_Flight/
- pages.yml builds app/ on pushes to main (unit tests first) and deploys app/dist
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
