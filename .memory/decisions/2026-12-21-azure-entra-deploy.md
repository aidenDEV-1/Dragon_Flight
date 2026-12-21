# Decisions: 회사 Azure · Entra ID 전용 배포 + 사내 랭킹

- Date: 2026-12-21
- Status: Confirmed

## D01. 보스 얼굴 그림을 넣고, 이 Mac에서 빌드해 배포
- **Chosen**: `app/dist`를 이 Mac에서 빌드하고 SWA CLI(`swa deploy`)로 올린다. 보스 얼굴 그림 10장(`boss-dragon*.png`, `waxball-1..5.png`)이 포함된다. GitHub Actions 자동 배포는 쓰지 않는다.
- **Rationale**: 얼굴 그림은 gitignore라 CI 빌드에는 빠진다. 올라가는 것은 `app/dist`뿐이다(게임 PNG 226장 = 공개 저장소의 216장 + 보스 그림 10장). `design-assets/`, `reference/`, `dragon-preview.png`는 올라가지 않는다. 로그인한 직원은 개발자 도구로 그림 파일을 받을 수 있다는 점을 사용자에게 알렸다.
- 직원 사진 폴더(`app/src/assets/faces/`)는 지금 비어 있다(README만). 적 얼굴은 외계인으로 나온다.

## D02. 공개 GitHub Pages 사이트를 내린다
- **Chosen**: `.github/workflows/pages.yml`을 지우고 저장소의 Pages 게시를 끈다(`gh api -X DELETE repos/aidenDEV-1/Dragon_Flight/pages`).
- **Rationale**: 게임은 회사 Entra 로그인 사용자만 하게 한다. 저장소는 PUBLIC이고, Pages(`https://aidendev-1.github.io/Dragon_Flight/`)에 얼굴 없는 버전이 누구나 볼 수 있게 올라가 있었다.
- 저장소 자체(PUBLIC)는 이번 범위가 아니다(요청 밖 발견으로 보고).

## D03. 범위: 게임 + 사내 랭킹
- **Chosen**: 이미 있는 `api/`(Azure Functions v4, Table Storage `BestScores`, `x-ms-client-principal`로 신원 확인)를 SWA 관리형 API로 함께 배포한다. 게임이 판이 끝날 때 `POST /api/scores`를 보내고, 명예의 전당이 `GET /api/leaderboard`를 읽는다.
- **Rationale**: 사용자 선택. API·도메인 로직·테스트는 이미 있고, 게임 쪽 연결만 없다(README: "로컬 전용 모드").

## D04. 명예의 전당 '순위' 탭을 사내 랭킹으로 교체
- **Chosen**: 탭은 2개(순위 | 기록) 그대로다. '순위' 탭은 사내 상위 7명(Entra 실명 · 점수)과 맨 아래 '내 순위'를 보여 준다. 브라우저 상위 7판 목록(`hof.ranks`)은 화면에서 빠진다.
- **Rationale**: 사용자 선택. 행 레이아웃이 7칸 고정(`rankRowsY` 7개)이라 API 응답(최대 10명)에서 7명만 쓴다.
- **자동 결정**:
  - API를 못 쓰면(로컬 `npm run dev`, 네트워크 오류, 401) '순위' 탭에 "랭킹을 불러올 수 없습니다"를 보여 준다. 게임은 계속 된다.
  - 점수 전송이 실패해도 게임오버 화면과 브라우저 최고 기록(`recordLocalBest`)은 지금처럼 동작한다.
  - '기록' 탭(판당 최고 카운터), 코인·스킨·상점은 지금처럼 브라우저(localStorage)에 남는다.

## D05. 점수 위조 방지: 지금 그대로
- **Chosen**: API의 범위 검사(`isValidGameResult`)와 서버 측 점수 재계산만 둔다. 이상한 기록은 관리자가 Azure Portal / Storage Explorer에서 `BestScores` 행을 지운다.
- **Rationale**: 사용자 선택(사내 재미용).

## D06. 접속 대상: 배포 테넌트 전체 구성원
- **Chosen**: 배포 테넌트에 **단일 테넌트** App Registration을 만든다. `staticwebapp.config.json`의 `openIdIssuer`를 그 테넌트로 정한다. 그 테넌트 계정(게스트 포함)이면 누구나 들어온다. 모든 경로는 `authenticated` 역할이 필요하고, 401은 `/.auth/login/aad`로 보낸다(기존 설정 유지).
- **Rationale**: 사용자 선택. SWA 무료 플랜의 기본 AAD 공급자는 아무 Microsoft 계정이나 받으므로, 커스텀 공급자를 쓰는 **Standard 플랜**이 필요하다.

## D07. 테넌트는 아직 정하지 않음: "로그인만 하면 배포되는" 스크립트
- **Chosen**: 대상 테넌트는 지금 로그인된 `ms.kpc.or.kr`(다른 프로젝트용)이 **아니다**. 테넌트 ID·구독은 코드에 박지 않고, 로그인한 계정(`az account show`)에서 읽는다. 루트 `package.json` 스크립트:
  - `azure:login`: 저장소 전용 CLI 프로필로 `az login --tenant <id>`
  - `azure:setup`: 한 번만. 다시 실행해도 안전(idempotent)
    - 리소스 그룹, Storage 계정, SWA(Standard)를 만든다.
    - App Registration + client secret을 만들고, 리디렉션 URI `https://<host>/.auth/login/aad/callback`을 넣는다.
    - SWA 앱 설정 `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `STORAGE_CONNECTION_STRING`, `BEST_SCORES_TABLE`을 넣는다.
  - `deploy`: 앱·API 빌드 → `openIdIssuer`에 테넌트 ID를 넣은 설정으로 → `swa deploy --env production`(배포 토큰은 az로 조회)
- **Rationale**: 사용자 요청("테넌트 다시 로그인만 하면 배포되게 코드만 준비"). **실제 리소스 생성·배포는 비용 승인 뒤** 사용자가 실행한다(SWA Standard 월 약 9달러).
- **기본값**(설정 파일 하나에 모아 바꿀 수 있게):
  - 리소스 그룹 `dragonflight-rg`
  - SWA 지역 `eastasia`(SWA는 koreacentral 미지원), Storage 지역 `koreacentral`
  - 이름 접두사 `dragonflight`
- `staticwebapp.config.json`의 `<TENANT_ID>` 자리표시자는 저장소에 그대로 두고, 배포 때 빌드 결과물 쪽 사본에만 채운다(공개 저장소에 테넌트 ID를 남기지 않음).

## D08. 폴더별 Azure 로그인 분리
- **Chosen**: 모든 Azure 스크립트가 `AZURE_CONFIG_DIR=<repo>/.azure`를 스스로 지정한다. `.vscode/settings.json`의 `terminal.integrated.env.osx`에도 같은 값을 넣어, 이 폴더의 VS Code 터미널에서 `az`를 직접 쳐도 분리된 프로필을 쓴다. `.azure/`는 `.gitignore`에 넣는다(토큰 포함).
- **Rationale**: 사용자가 이 폴더는 다른 테넌트, 다른 폴더(VS Code 창)는 `ms.kpc.or.kr`을 쓰고 싶어 한다. Azure CLI는 기본으로 `~/.azure`를 모든 폴더가 함께 쓴다. VS Code Azure 확장의 계정은 폴더별로 나뉘지 않지만, 배포는 CLI로만 하므로 상관없다.

## D09. API 런타임
- **Chosen**: SWA 관리형 Functions, `platform.apiRuntime: "node:20"`(기존 설정 유지). 로컬 Node는 22(`.nvmrc`).
- **Rationale**: SWA 관리형 API가 지원하는 Node 버전에 맞춘다. API 코드는 Node 20에서 도는 문법만 쓴다(tsc 출력).
