# SKY ADVENTURE

사내 전용 2D 종스크롤 슈팅 게임과 Entra ID 기반 랭킹.

**바로 플레이:** https://aidendev-1.github.io/Dragon_Flight/ (설치 없이 브라우저에서 실행, `main`에 push하면 자동 갱신)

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
npm run dev        # 게임만 (Vite, http://localhost:5180) — 로그인·랭킹 없이 브라우저 단독 실행
npm run dev:full   # 배포 환경 흉내: Azurite + Functions + Vite + SWA 에뮬레이터(http://localhost:4280)
```

- 지금은 **로컬 전용 모드**입니다. 최고 기록은 브라우저(localStorage)에만 저장되고, 로그인·서버 랭킹은 배포 단계에서 연결합니다(`api/` 코드는 보존).
- `dev:full` 사용 시 SWA 에뮬레이터 로그인 폼에서 `User ID`가 사용자 식별 키, `Username`이 표시 이름이 됩니다. 로컬 에뮬레이터는 아무 사용자나 로그인시켜 주므로 회사 테넌트 제한은 검증되지 않습니다.

## 조작

| 키 | 동작 |
|---|---|
| 방향키 / WASD | 이동 (공격은 자동 발사) |
| Space | 대쉬 (방향키를 누른 상태에서만: 이동 방향으로 가로 144px·세로 120px, 0.1초 무적, 쿨타임 3초 — 하단 DASH 바) |
| Shift | 궁극기 (하단 게이지 100%일 때 또는 ULT 사용권 보유 시, 준비되면 `SHIFT!` 표시. 누르고 있어도 1번만) |
| ESC | 일시정지 / 재개 (창 포커스를 잃어도 자동 일시정지) |
| Enter | 시작 / 다시 하기 (타이틀은 Space로도 시작) |

## 게임 규칙

- **화면**: 3:4 세로형(게임 좌표 576×768), 창 크기에 맞춰 확대(넓어진 폭에 맞춰 가로 이동·대시 1.2배, 적 스폰 1.2배 자주)
- **점수** = 처치 수 × 1 + 생존 초 × 10 + 보스 점수(보스 피해 1당 10점 + n번째 보스 처치 n×5000점)
- **난이도**: 3분(180초) 주기 곡선을 반복하며, 주기마다 이전 주기의 끝 난이도에서 이어서 오릅니다. 75초에 보스 등장. 1차 보스가 살아 있는 동안 잡몹 압박은 110초까지 서서히 오른 뒤 그 값에서 멈추고 일반형·돌진형만 나오며, 135초는 숨 고르기 구간입니다. 1차 보스 처치 이후에는 처치 시각 기준으로 3초 숨 고르기(1.0) → 3.0(~13초) → 3.8(~23초) → 4.7까지 서서히(~40초) 오르고, 보스전 중에는 4.2로 유지됩니다(3차 보스부터는 보스마다 +0.8).
- **적 5종**
  - 일반형: 직선 하강 + 플레이어 조준 사격. 체력은 보스 단계별로 1(1차 보스 전) → 2(1차 보스부터) → 3(2차 보스부터) → 4(3차 보스 20초 전부터)
  - 돌진형(30초~): 좌·우 상단에서 약하게 따라오며 돌진, 부딪히면 체력 −1. 2차 보스가 나오기 전에는 아래 방향(±45°)으로만 휘고, 옆·위로 피하면 그대로 아래로 떨어짐. 체력 최대 2
  - 저격형(50초~): 조준선 0.5초 예고 후 레이저로 저격(2초 간격), 3회 후 퇴장. 2차 보스가 나오기 전까지는 화면에 최대 3마리. 2차 보스가 나오기 전에는 위에서만, 2차 보스가 나타난 뒤에는 위·왼쪽·오른쪽·아래 사방에서 나타나 기체를 조준. **어떤 공격으로도 제거되지 않음(탄이 통과, 궁극기 제외) — 피해서 대응**
  - 방어형(90초~): 강철 회색 몸체. 방어막이 공격 3번을 막고(링이 점점 흐려짐), 깨지면 본체는 1번에 격추(난이도 4.0 이상에서 나온 방어형은 본체 2번, 방어막이 깨지는 순간 5갈래 반격)(무기 상관없이 한 번 쏜 것 = 1번). 1.8초 장전 후 빨간 굵은 탄 3갈래, 방어막이 깨지면 격분해 1.1초마다 5갈래
  - 지뢰형(120초~): 1초 경고 원 → 폭발 순간 원 안이면 체력 −1
- **보스 2종**(주기마다 교대: 포격함 → 요새 → …, 주기마다 체력 +50%·공격 간격 단축): 체력 60%/25%에서 PHASE 2 / FINAL로 강화, 최상단 체력 바 표시. 보스 점수: 피해 1당 10점 + n번째 보스 처치 n×5000점. 1차 보스는 75초, 그 뒤로는 앞 보스 처치 40초 뒤에 다음 보스가 나옵니다(보스를 건너뛰지 않음). 등장 시 0.9초간 WARNING 연출과 함께 화면이 멈췄다가 바로 재개됩니다. 요새는 작은 저격 모브(처음 2마리, 8초마다 +1, 최대 6)를 거느리며, 모브는 라임색 총알을 조준선 없이 일직선으로 쏩니다. 모브는 처치 가능(코인 1)하고 요새가 죽으면 함께 사라집니다.
- **파워업**(적 처치 시 12% + 15~20초마다 화면 위에서 보너스 1개, 보스전 중에는 8~12초마다): P 공격, S 보호막(피격 1회 무효), H 회복(체력 +1, 최대 3), ULT 궁극기 사용권 +1(쌓임, 게이지가 안 찼을 때 Shift로 1회 사용 — 게이지가 차 있으면 게이지 먼저). 아이템은 네모 아이콘으로 떨어짐(금색 총알+화살표 = 공격, 파란 방패 = 보호막, 분홍 + = 회복, 보라 ULT = 궁극기 사용권) — 비중 공격 58% · 회복 24% · 보호막 15% · 궁극기 사용권 3%, 기체 60px 안에 들어오면 코인처럼 끌려옴
- **레벨 상한**: 1차 보스 전 Lv8, 1차 보스전 중 Lv13, 1차 처치 후 Lv19, 2차 보스전부터 Lv24. 상한에 걸린 P는 코인 1개로 떨어집니다.
- **무기**(P 로 1→24단계, 모든 탄은 위로 직진 — 기체를 움직이면 탄 줄이 휘어 보임): 캡슐 브레스 1~5줄(1~5) → 5줄 굵은 캡슐(6~8, 피해 1.2~1.6) → 관통 보라 브레스 3·3·4·4·5줄(9~13, 피해 3.0~3.4, 5줄이 되는 Lv13부터 발사 속도 약 18% 증가) → 더 강해지는 보라 브레스(14~16, 피해 3.5~4.5) → 펫이 1초마다 위로 직선 탄 1~5발(17~21, 탄 피해 4.7~5.5) → Lv22에 진화 3장 중 하나를 클릭해 선택(Lv22~24, 만렙 24): 펫 추가(반대편 펫 3→5발) / 무기 증강(광선 탄 2줄, 점점 굵게) / 궁극기 증강(사용권 +1, 충전 ×1.5→×2→×2.5, 적 탄 제거, Lv24 금빛 파동·보스 15%). 24단계(만렙)에서 P 를 또 먹으면 5초 연사 가속
- **코인**: 일반 적 30% 1개, 돌진형·방어형 2개, 보스 30개. 기체 60px 안에 들어오면 끌려옴. 게임오버 화면에 이번 판/보유 코인 표시(브라우저에 저장, 점수에는 미포함)
- **궁극기**: 처치 +2%, 초당 +1%, 보스 명중 +0.1%로 충전. 화면의 적 전멸(처치 인정, 저격형 제외) + 보스 최대 체력 10% 피해 + 1.5초 무적. 적 탄·지뢰 경고는 남습니다.

### 밸런스 조정 위치

수치는 모두 상수로 분리되어 있습니다.

| 항목 | 파일 |
|---|---|
| 난이도 곡선·주기 보너스·수치 변환·적 해금/비중 | `app/src/logic/difficulty.ts` |
| 무기 20단계·발사 간격 | `app/src/logic/weapon.ts` |
| 파워업 드롭률·비중·연사 시간 | `app/src/logic/powerups.ts` |
| 궁극기 충전량·효과 | `app/src/logic/ultimate.ts` |
| 적 유형별 체력·속도·돌진·방어막 | `app/src/logic/enemyStats.ts` |
| 저격형 타이밍 | `app/src/logic/sniper.ts` |
| 지뢰 크기·경고 시간·개수 | `app/src/logic/mines.ts` |
| 보스 체력·페이즈·보상·주기 강화 | `app/src/logic/boss.ts` |
| 보스 패턴 | `app/src/entities/bossA.ts`, `app/src/entities/bossB.ts` |

## 테스트 / 빌드

```bash
npm test
npm run build
```

## 브라우저 검증 (e2e)

설치된 Chrome을 `playwright-core`로 조종해 실제 게임 화면에서 규칙을 확인합니다. 개발 모드에서만 노출되는 `window.__SKY_GAME__` 훅을 사용하므로 **`npm run dev`가 켜져 있어야** 합니다.

```bash
npm run dev                         # 다른 터미널에서 실행해 둠
npm --prefix app run e2e            # 전체 12개 묶음 (약 7분)
npm --prefix app run e2e -- mines   # 특정 묶음만: weapon-powerups, ultimate, enemies, sniper, mines, boss-gunship, boss-fortress, boss-cycle, dash, coins, effects, combat
```

- 스크린샷은 `app/e2e/out/`에 저장됩니다(git 제외).
- 환경변수: `CHROME_PATH`(기본 macOS Chrome 경로), `E2E_URL`(기본 `http://localhost:5180/`), `E2E_OUT`.

## 배포 메모 (아직 범위 밖)

- 게임 화면만 GitHub Pages로 게시한다(.github/workflows/pages.yml). 랭킹·로그인(API)은 아직 범위 밖이다.
- Azure Static Web Apps **Standard** 플랜 (커스텀 Entra 공급자는 Standard 전용)
- 회사 테넌트 단일 테넌트 App Registration 생성 → 리디렉션 URI `https://<host>/.auth/login/aad/callback`
- SWA 앱 설정: `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `STORAGE_CONNECTION_STRING`, `BEST_SCORES_TABLE`
- `app/staticwebapp.config.json`의 `<TENANT_ID>`를 회사 테넌트 ID로 교체
- 랭킹 이름은 `userDetailsClaim: "name"` 설정으로 Entra 실명을 사용합니다. 배포 후 한 번 로그인해 랭킹에 실명이 보이는지 확인하세요 (`알 수 없음`이 보이면 토큰에 `name` 클레임이 없는 것 — App Registration의 토큰 구성 확인).
- 기록 관리(삭제·초기화)는 Azure Portal / Storage Explorer에서 `BestScores` 테이블을 직접 편집
