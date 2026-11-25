# SKY ADVENTURE

사내 전용 2D 종스크롤 슈팅 게임과 Entra ID 기반 랭킹.

- `app/` — Phaser 3 + TypeScript + Vite 게임 클라이언트
- `api/` — Azure Functions(Node v4 모델, TypeScript) 랭킹 API, Azure Table Storage 저장
- `app/staticwebapp.config.json` — Azure Static Web Apps 라우팅/인증 설정

## 요구사항

- **Node 22** (Azure Functions Node 워커는 18/20/22만 지원)
  - nvm 사용자: `nvm use`
  - Homebrew 사용자: `brew install node@22` 후 매 셸에서
    `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`
- Azure CLI, SWA CLI, Functions Core Tools, Azurite는 **전역 설치 불필요** (npm devDependency로 설치됨)

## 설치

```bash
npm run setup
cp api/local.settings.sample.json api/local.settings.json
```

## 로컬 실행

```bash
npm run dev
```

- Azurite(Table, 10002) + Functions(7071) + Vite(5180) + SWA 에뮬레이터(4280)가 함께 실행됩니다.
- 브라우저에서 `http://localhost:4280` 접속 → SWA 에뮬레이터 로그인 폼이 나타납니다.
  - `User ID`가 사용자 식별 키, `Username`이 랭킹 표시 이름(실명 역할)이 됩니다 (예: User ID `u1`, Username `홍길동`). 이메일처럼 `@`가 들어간 값은 `알 수 없음`으로 표시됩니다.
  - SWA는 API로 전달하는 사용자 정보에서 claims를 제거하므로, Claims 칸은 비워도 됩니다.
  - 다른 사용자로 테스트하려면 로그아웃(`http://localhost:4280/.auth/logout`) 후 다른 User ID로 로그인합니다.
- **주의**: 로컬 에뮬레이터는 아무 사용자나 로그인시켜 주므로, 회사 테넌트 제한은 로컬에서 검증되지 않습니다.

## 테스트 / 빌드

```bash
npm test
npm run build
```

## 배포 메모 (아직 범위 밖)

- Azure Static Web Apps **Standard** 플랜 (커스텀 Entra 공급자는 Standard 전용)
- 회사 테넌트 단일 테넌트 App Registration 생성 → 리디렉션 URI `https://<host>/.auth/login/aad/callback`
- SWA 앱 설정: `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `STORAGE_CONNECTION_STRING`, `BEST_SCORES_TABLE`
- `app/staticwebapp.config.json`의 `<TENANT_ID>`를 회사 테넌트 ID로 교체
- 랭킹 이름은 `userDetailsClaim: "name"` 설정으로 Entra 실명을 사용합니다. 배포 후 한 번 로그인해 랭킹에 실명이 보이는지 확인하세요 (`알 수 없음`이 보이면 토큰에 `name` 클레임이 없는 것 — App Registration의 토큰 구성 확인).
- 기록 관리(삭제·초기화)는 Azure Portal / Storage Explorer에서 `BestScores` 테이블을 직접 편집
