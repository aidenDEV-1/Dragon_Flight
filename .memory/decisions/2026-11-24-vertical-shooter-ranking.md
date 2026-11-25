# Decisions: 사내 2D 종스크롤 슈팅 게임 + Entra ID 랭킹

- Date: 2026-11-24
- Status: Confirmed

> 표기: **[사용자 선택]** = 인터뷰에서 사용자가 고른 것, **[자동 확정]** = 코드·환경 확인 또는 선택된 결정에서 자연스럽게 따라오는 기본값.

## D01. 플랫폼 / 기술 스택 [사용자 선택]
- **Chosen**: 웹 브라우저 게임 — Phaser 3 + TypeScript + Vite
- **Rationale**: 설치 없이 사내에서 바로 플레이 가능하고, Entra ID(웹 로그인)와 궁합이 가장 좋음. 프로젝트가 비어 있어 기존 제약 없음.

## D02. 백엔드 / 호스팅 [사용자 선택]
- **Chosen**: Azure Static Web Apps(SWA) + 관리형 Azure Functions(Node/TypeScript) API + Azure Table Storage
- **Rationale**: Entra ID를 쓰는 회사라 Azure가 자연스럽고, 정적 호스팅·인증·API가 한 리소스로 묶여 구성이 가장 단순. 랭킹 데이터는 단순 키-값이라 Table Storage로 충분하고 저렴.

## D03. 접근 제어 (회사 사람만) [사용자 선택]
- **Chosen**: SWA **Standard 플랜** + 회사 테넌트 전용(단일 테넌트) App Registration을 커스텀 인증 공급자로 연결. `staticwebapp.config.json`에서 모든 경로(`/*`, `/api/*`)를 `authenticated` 역할로 보호하고, 401 시 `/.auth/login/aad`로 리다이렉트.
- **Rationale**: SWA 기본(Free) Entra 로그인은 아무 MS 계정이나 통과하므로, 테넌트 제한은 issuer를 회사 테넌트로 고정한 커스텀 등록이 필요(Standard 전용, 약 $9/월). 게임 정적 파일까지 외부인 차단됨.

## D04. 사용자 식별 / 표시 이름 [사용자 선택 + 자동 확정]
- **Chosen**: 저장 키는 Entra 객체 ID(`oid` 클레임, SWA `x-ms-client-principal`의 `userId`)를 사용. 랭킹 표시는 토큰의 `name` 클레임(Entra 표시 이름). 닉네임 입력 없음.
- **Rationale**: oid는 이름·이메일이 바뀌어도 불변. 표시 이름은 사칭이 불가하고 별도 관리 불필요. 이름은 제출 시마다 최신 값으로 갱신.
- **Open issue (2026-11-25, 구현 중 발견)**: Azure SWA 는 API 로 전달하는 `x-ms-client-principal` 에서 **claims 를 제거**한다(SWA CLI `function.handler.js` 주석, MicrosoftDocs issue 86803). 따라서 API 에서는 oid·name 클레임을 받을 수 없고 현재 구현은 대체값으로 동작한다: 저장 키 = SWA `userId`(사용자별 고유·불변), 표시 이름 = `userDetails`(보통 회사 이메일/UPN). 표시 이름을 실명으로 바꾸려면 별도 결정 필요.
- **Resolved (2026-11-25, 사용자: "실명만 보이게")**: 랭킹에는 **Entra 실명만** 표시한다. 사용자는 (c) `rolesSource` 방식을 골랐으나, 같은 결과를 더 단순·안전하게 내는 SWA 공식 설정 `azureActiveDirectory.userDetailsClaim = "name"` 으로 구현(SWA 가 서버 측에서 `userDetails` 를 실명으로 채움 → 위조 불가, 추가 함수·테이블 불필요). `rolesSource` 는 로컬 폼 로그인에서 호출되지 않아 검증 불가하다는 점도 확인. 안전장치: 이름 후보에 `@` 가 있으면(이메일/UPN) 표시하지 않고 `알 수 없음` 으로 대체. 저장 키는 SWA `userId` 유지. 실제 Entra 토큰의 `name` 클레임 반영 여부는 배포 후 확인 필요.

## D05. 점수 공식 [사용자 선택]
- **Chosen**: `score = kills × 1 + floor(survivalMs / 1000) × 10`
- **Rationale**: 사용자가 명시한 비율. 생존 1초가 처치 10마리와 같아 **생존 시간이 순위를 주도**함(의도된 설계). 생존 시간은 ms로 저장하고 점수 계산 시 초 단위 내림.

## D06. 랭킹 범위 [사용자 선택]
- **Chosen**: 1인 1기록(개인 최고 점수), 전체 기간 단일 랭킹. 동점 시 먼저 달성한 기록이 상위(`achievedAt` 오름차순).
- **Rationale**: 가장 단순한 저장 구조. 개인 최고 기록만 유지하면 되므로 테이블 1개로 충분.
- **Note [자동 확정]**: 모든 판 기록은 저장하지 않고 최고 기록만 upsert(갱신 시에만 덮어씀).

## D07. 랭킹 UI [사용자 선택]
- **Chosen**: 상위 **10명**(순위·이름·점수·처치 수·생존 시간) + 하단에 내 최고 기록과 내 순위. 타이틀 화면과 게임오버 화면에서 표시. 신기록 달성 시 'NEW BEST' 강조.
- **Rationale**: 사용자가 Top 10으로 조정. 내 순위를 함께 보여 동기 부여.

## D08. 치트 방지 [사용자 선택]
- **Chosen**: 서버 측 검증 없음. 클라이언트가 계산한 kills/survivalMs를 그대로 수용(타입·음수 여부 정도의 입력 형식 검사만 수행 [자동 확정]).
- **Rationale**: 사내 신뢰 기반. 조작 기록은 D09의 수동 관리로 대응.

## D09. 기록 관리(관리자 기능) [사용자 선택]
- **Chosen**: 별도 관리자 화면/API 없음. Azure Portal 또는 Storage Explorer에서 테이블 행을 직접 삭제·초기화.
- **Rationale**: 구현 범위 최소화. 사용 빈도가 낮을 것으로 예상.

## D10. 공격 스킬 (자동 발사 + 성장) [사용자 선택]
- **Chosen**: 기본 직선탄 자동 발사. 적 처치 시 확률적으로 파워업 아이템 드롭 → 획득 시 공격 단계 상승(탄 개수 증가 → 발사 속도 증가 → 확산탄 등), 최대 단계 존재.
- **Rationale**: 종스크롤 슈팅의 고전 방식으로 구현 범위 대비 재미가 큼.

## D11. 체력 / 난이도 [사용자 선택]
- **Chosen**: 플레이어 HP 3. 피격 시 HP −1 + 짧은 무적 시간(깜빡임). HP 0이면 게임오버. 보스 없음, 무한 모드. 경과 시간에 비례해 적 스폰 빈도·적 체력·적 탄속이 연속적으로 증가(상한 있음).
- **Rationale**: 생존 시간 경쟁에 적합하고, 난이도 곡선을 순수 함수로 분리해 테스트 가능.

## D12. 입력 [사용자 선택]
- **Chosen**: 키보드 전용 — 방향키 / WASD 로 상하좌우 이동(화면 경계 밖으로 못 나감). PC 전용.
- **Rationale**: 사내 PC 플레이 전제. 터치 입력은 범위 밖.

## D13. 그래픽 에셋 [사용자 선택]
- **Chosen**: Phaser Graphics로 코드에서 도형/단순 픽셀 스타일 텍스처 생성. 텍스처 키 기반으로 구성해 추후 스프라이트 이미지로 교체 용이하게.
- **Rationale**: 외부 저작권 문제 없음, 에셋 준비 없이 바로 개발 가능.

## D14. 일시정지 / 사운드 [사용자 선택]
- **Chosen**: ESC로 일시정지/재개(일시정지 중 생존 시간 정지). 브라우저 창 포커스 이탈·탭 전환 시에도 자동 일시정지. 사운드 없음.
- **Rationale**: 사무실 환경 고려. 사운드는 다음 범위로 미룸.
- **Clarified (2026-11-24, 사용자)**: 일시정지 후 다른 화면으로 나갔다가 돌아와도 그 판이 유지되고, 재개 후 끝나면 기록이 정상 저장되기만 하면 된다(자리 비운 시간은 생존 시간에서 제외). 추가 기능 불필요.

## D15. 점수 제출 실패 처리 [사용자 선택]
- **Chosen**: 실패 시 게임오버 화면에 오류 메시지 + '다시 제출' 버튼. 401(세션 만료)이면 결과를 `sessionStorage`에 임시 보관 → 재로그인 후 복귀 시 자동 제출 후 삭제.
- **Rationale**: 기록 유실 방지. sessionStorage는 탭 단위라 다른 사용자와 섞일 위험이 낮음.
- **Clarified (2026-11-24, 사용자)**: 네트워크·서버 오류로 저장 실패한 기록은 '다시 제출' 없이 화면을 떠나면 **사라져도 된다**. 보관은 세션 만료(401) 경우에만.

## D16. 배포 / 로컬 개발 [사용자 선택]
- **Chosen**: **로컬 개발만 우선.** SWA CLI(npm devDependency)로 인증을 에뮬레이션하고, Azurite(로컬 Storage 에뮬레이터)로 Table Storage 대체. GitHub Actions 배포·Azure 리소스 생성은 이번 범위 밖.
- **Rationale**: 사용자 선택. 다만 D03 설정 파일(`staticwebapp.config.json`)은 미리 작성해 추후 배포 시 그대로 사용.
- **Note [자동 확정]**: 로컬 환경에 Node v26 / npm 11 있음, Azure CLI·SWA CLI·Functions Core Tools 미설치 → 모두 npm devDependency로 설치해 전역 설치 의존 제거. Storage 연결 문자열은 환경변수(`local.settings.json`, git 제외)로 주입.

## D17. 테스트 [사용자 선택]
- **Chosen**: Vitest 로직 단위 테스트 — 점수 계산, 난이도 곡선, 파워업 단계, API(최고기록 갱신 조건, 랭킹 정렬·동점 처리, `x-ms-client-principal` 헤더 파싱). 게임 화면은 수동 확인.
- **Rationale**: 핵심 규칙을 Phaser와 분리된 순수 함수로 두어 빠르게 검증.

## D18. API 계약 [자동 확정]
- **Chosen**:
  - `POST /api/scores` — body `{ kills: number, survivalMs: number }` → 서버가 점수 계산 후 최고 기록이면 갱신. 응답 `{ score, best, isNewBest, rank }`.
  - `GET /api/leaderboard` — 응답 `{ top: [{ rank, name, score, kills, survivalMs }] (최대 10), me: { rank, score, kills, survivalMs } | null }`.
  - 사용자 정보는 SWA가 주입하는 `x-ms-client-principal` 헤더에서만 읽음(클라이언트가 보낸 이름/ID는 신뢰하지 않음).
- **Rationale**: D04~D08에서 파생. 점수는 공식 일관성을 위해 서버에서 재계산.

## D19. 데이터 모델 [자동 확정]
- **Chosen**: Table `BestScores` — PartitionKey `"global"`, RowKey `oid`, 필드 `name, score, kills, survivalMs, achievedAt`. 랭킹 조회는 파티션 전체 조회 후 메모리 정렬.
- **Rationale**: 사내 인원 규모(수백~수천 행)에서는 전체 조회 정렬이 충분히 빠르고 가장 단순. Table Storage는 정렬 인덱스가 없음.

## D20. 프로젝트 구조 / UI 언어 [자동 확정, 2026-11-24 수정]
- **Chosen**: 루트에 `app/`(Phaser + Vite 프론트엔드), `api/`(Azure Functions). SWA 설정 파일은 **`app/staticwebapp.config.json`** (루트 아님). 세로형 고정 해상도 캔버스 480×800 을 화면에 맞춰 스케일. UI 텍스트는 한국어.
- **Rationale**: SWA 표준 레이아웃. 설정 파일은 SWA 배포가 `app_location`(= `app/`)에서 읽으므로 그 안에 두고, 로컬 SWA CLI 에는 `--swa-config-location app` 으로 지정. 세로형은 종스크롤 장르 관례.

## D21. 게임 표시명 [사용자 선택]
- **Chosen**: `SKY ADVENTURE` (HTML `<title>`, 타이틀 화면, 패키지명 `sky-adventure*`, sessionStorage 키 접두어 `skyadventure.`).
- **Rationale**: 사용자 지정. 저장소명(Dragon_Flight)과 같은 이름의 기존 상용 게임과 구분.

## D22. 로컬 Node 런타임 [사용자 위임 → 확인 후 확정]
- **Chosen**: Homebrew `node@22`(v22.23.5, npm 10.9.9, keg-only, `/opt/homebrew/opt/node@22/bin`). 모든 개발 명령은 이 경로를 PATH 앞에 두고 실행. `.nvmrc` = `22`, `engines.node` = `>=20 <23`.
- **Rationale**: Azure Functions Node 워커는 18/20/22 만 지원. 2026-11-24 에 이 PC 에서 Core Tools 4.17.0 + `@azure/functions` v4 HTTP 함수 실행·호출 성공을 직접 확인. nvm/fnm 은 설치되어 있지 않음.
- **Known issue**: `node@22` 설치 시 Homebrew 가 공용 의존성 `simdjson` 을 4.6.11 → 5.3.0 으로 올려, 기본 `node`(v26.9.0, `libsimdjson.33` 링크)가 실행 불가 상태가 됨. 사용자 승인 후 `brew upgrade node` 로 기본 node 를 v26.13.1 로 올려 복구 완료(2026-11-24). Node 22 정상 동작 재확인.
