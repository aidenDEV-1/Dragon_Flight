# Task: T01 루트/API 스캐폴드 + 점수 공식 모듈

## Status: done

## Goal
빈 저장소에 루트 개발 도구(npm 스크립트, Azurite, SWA CLI), `.gitignore`, 배포용 `staticwebapps.config.json`, 그리고 빌드·테스트가 되는 `api/` Azure Functions(Node v4 모델, TypeScript) 프로젝트를 만든다. 첫 도메인 코드로 서버·클라이언트가 공유할 **점수 공식/입력 검증 모듈**을 넣어 `tsc` 와 `vitest` 가 실제로 돌아가는 상태를 만든다(빈 프로젝트는 tsc가 "No inputs" 로 실패하므로 Task 검증이 성립하지 않음).

## Decision Summary
- D01/D02/D16/D17/D20: Azure Functions v4 Node 모델 + TS, Vitest, 로컬 전용(SWA CLI·Azurite·Functions Core Tools 를 **npm devDependency** 로 설치, 전역 설치 금지).
- D03: 단일 테넌트 커스텀 Entra 인증 + 전 경로 `authenticated` 보호 설정 파일을 미리 작성(로컬 SWA CLI 는 이 파일의 routes/responseOverrides 를 적용하지만 테넌트 제한은 에뮬레이트 못함).
- D05: `score = kills × 1 + floor(survivalMs / 1000) × 10`. D08: 타입·음수·상한 형식 검사만.
- **D20 보정**: `staticwebapps.config.json` 위치는 루트가 아니라 `app/staticwebapps.config.json` (SWA 배포 시 `app_location` 에서 읽히고, 로컬 SWA CLI 에는 `--swa-config-location app` 으로 지정). 결정 문서와의 차이는 이 이유 때문.

## Implementation

### I01. 루트 도구 / Git 설정

- Related Files:
  - `package.json` :: (root) — 개발 오케스트레이션 스크립트 + 공통 devDependencies; new
  - `.gitignore` :: — 빌드 산출물·비밀·에뮬레이터 데이터 제외; modify
  - `.nvmrc` :: — Functions 런타임 호환 Node 버전 고정; new
  - `README.md` :: — 로컬 실행 방법; new

#### Details
- **루트 `package.json`** (정확히 아래 내용, 버전은 설치 시점 최신 호환 버전으로 `npm install -D` 하되 메이저는 유지):
  ```json
  {
    "name": "sky-adventure",
    "private": true,
    "version": "0.1.0",
    "description": "사내 2D 종스크롤 슈팅 게임 + Entra ID 랭킹",
    "engines": { "node": ">=20 <23" },
    "scripts": {
      "setup": "npm install && npm --prefix api install && npm --prefix app install",
      "dev": "concurrently -k -n storage,api,web -c blue,magenta,green \"npm:dev:storage\" \"npm:dev:api\" \"npm:dev:swa\"",
      "dev:storage": "azurite-table --location .azurite --silent --skipApiVersionCheck --tableHost 127.0.0.1 --tablePort 10002",
      "dev:api": "npm --prefix api start",
      "dev:swa": "swa start http://localhost:5173 --run \"npm --prefix app run dev\" --api-devserver-url http://localhost:7071 --swa-config-location app --port 4280",
      "test": "npm --prefix api test && npm --prefix app test",
      "build": "npm --prefix api run build && npm --prefix app run build"
    },
    "devDependencies": {
      "@azure/static-web-apps-cli": "^2",
      "azurite": "^3",
      "concurrently": "^9"
    }
  }
  ```
  - `app/` 은 P02-T01 에서 생성되므로 **이 Task 에서는 `npm run dev`, 루트 `npm test`/`npm run build` 를 검증하지 않는다** (`app` 없음). `setup` 도 이 Task 에서는 `npm install && npm --prefix api install` 까지만 실행해 검증.
- **`.gitignore`** — 기존 두 줄(`/.memory/current.md`, `/.agents`)은 **반드시 유지**하고 파일 끝 개행을 추가한 뒤 아래를 덧붙인다:
  ```gitignore
  node_modules/
  dist/
  .azurite/
  api/local.settings.json
  *.log
  .DS_Store
  .env
  .env.*
  ```
- **`.nvmrc`**: 내용 `22` 한 줄. 이유: Azure Functions Node 워커는 Node 18/20/22 계열만 지원. (버전 관리자가 있는 다른 개발자용 표기)
- **로컬 Node 실행 환경 (2026-11-24 확인됨, CRITICAL)**: 이 PC 에는 nvm/fnm 이 없고 Homebrew `node@22`(v22.23.5, npm 10.9.9) 가 keg-only 로 `/opt/homebrew/opt/node@22/bin` 에 설치돼 있다. 기본 `node`(v26) 는 이 Task 의 대상이 아니다. **이 Task 와 이후 모든 Task 의 npm/node/func 명령은 반드시 아래 접두어를 붙인 셸에서 실행한다**:
  ```bash
  export PATH="/opt/homebrew/opt/node@22/bin:$PATH"   # node -v → v22.x 확인 후 진행
  ```
  - 사전 검증 결과: 이 환경에서 `azure-functions-core-tools@4`(4.17.0) + `@azure/functions@4` 로 HTTP 함수 `func start` 및 호출 성공.
  - `npm` 셔뱅(`#!/usr/bin/env node`)은 PATH 의 첫 `node` 를 쓰므로, PATH 를 앞에 두지 않으면 npm 이 v26 으로 실행된다.
- **`README.md`** 섹션: `## 요구사항`(Node 22 — nvm 사용자는 `nvm use`, Homebrew 사용자는 `brew install node@22` 후 `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`), `## 설치`(`npm run setup`, `cp api/local.settings.sample.json api/local.settings.json`), `## 로컬 실행`(`npm run dev` → `http://localhost:4280`, SWA 에뮬레이터 로그인 폼에서 아무 userId/이름 입력 가능 — **로컬에서는 테넌트 제한이 검증되지 않음** 명시), `## 테스트`(`npm test`), `## 배포 메모`(아직 범위 밖: SWA Standard, App Registration, 앱 설정 `AZURE_CLIENT_ID`/`AZURE_CLIENT_SECRET`/`STORAGE_CONNECTION_STRING`, `app/staticwebapps.config.json` 의 `<TENANT_ID>` 교체).

### I02. SWA 라우팅·인증 설정

- Related Files:
  - `app/staticwebapps.config.json` :: — 테넌트 전용 로그인 + 전 경로 인증 필수; new (폴더 `app/` 은 이 파일만으로 생성, 나머지는 P02-T01)

#### Details
- **정확한 내용**:
  ```json
  {
    "auth": {
      "identityProviders": {
        "azureActiveDirectory": {
          "registration": {
            "openIdIssuer": "https://login.microsoftonline.com/<TENANT_ID>/v2.0",
            "clientIdSettingName": "AZURE_CLIENT_ID",
            "clientSecretSettingName": "AZURE_CLIENT_SECRET"
          }
        }
      }
    },
    "routes": [
      { "route": "/.auth/login/github", "statusCode": 404 },
      { "route": "/.auth/login/twitter", "statusCode": 404 },
      { "route": "/*", "allowedRoles": ["authenticated"] }
    ],
    "responseOverrides": {
      "401": { "statusCode": 302, "redirect": "/.auth/login/aad?post_login_redirect_uri=.referrer" }
    },
    "navigationFallback": { "rewrite": "/index.html", "exclude": ["/assets/*", "/api/*"] },
    "platform": { "apiRuntime": "node:20" }
  }
  ```
- 주의: `/*` 규칙은 `/api/*` 도 포함하므로, 세션 만료 시 API 호출도 302 리다이렉트된다. 클라이언트는 P02-T05 에서 `fetch(..., { redirect: 'manual' })` 로 이를 감지한다(이 설정을 바꾸지 말 것).

### I03. `api/` Functions 프로젝트 스캐폴드

- Related Files:
  - `api/package.json` :: — Functions 앱 패키지; new
  - `api/tsconfig.json` :: — CJS 출력, `src` → `dist`; new
  - `api/host.json` :: — Functions 호스트 설정; new
  - `api/local.settings.sample.json` :: — 로컬 설정 템플릿(커밋 대상); new
  - `api/vitest.config.ts` :: — 테스트 설정; new
  - `api/.funcignore` :: — 배포 제외 목록; new

#### Details
- **`api/package.json`**:
  ```json
  {
    "name": "sky-adventure-api",
    "version": "0.1.0",
    "private": true,
    "main": "dist/functions/*.js",
    "scripts": {
      "build": "tsc -p tsconfig.json",
      "watch": "tsc -w -p tsconfig.json",
      "clean": "rm -rf dist",
      "prestart": "npm run clean && npm run build",
      "start": "func start --port 7071",
      "test": "vitest run"
    },
    "dependencies": {
      "@azure/data-tables": "^13",
      "@azure/functions": "^4"
    },
    "devDependencies": {
      "@types/node": "^22",
      "azure-functions-core-tools": "^4",
      "typescript": "^5",
      "vitest": "^3"
    }
  }
  ```
  - `"type": "module"` 을 **넣지 않는다**(CJS 출력과 `main` glob 일치 유지).
  - `main` 의 `dist/functions/*.js` 는 `rootDir: src` 기준이므로 `src/functions/*.ts` 가 `dist/functions/*.js` 로 나온다. T04 전까지 `src/functions/` 가 없어도 빌드는 성공한다.
- **`api/tsconfig.json`**:
  ```json
  {
    "compilerOptions": {
      "target": "ES2022",
      "module": "Node16",
      "moduleResolution": "Node16",
      "lib": ["ES2022"],
      "types": ["node"],
      "rootDir": "src",
      "outDir": "dist",
      "strict": true,
      "esModuleInterop": true,
      "skipLibCheck": true,
      "forceConsistentCasingInFileNames": true,
      "sourceMap": true
    },
    "include": ["src/**/*.ts"]
  }
  ```
  - 테스트는 `api/test/` 에 두고 tsconfig `include` 에서 제외(빌드 산출물에 테스트가 섞이지 않게). Vitest 는 자체 변환이라 포함 불필요.
- **`api/host.json`**:
  ```json
  {
    "version": "2.0",
    "logging": { "logLevel": { "default": "Information" } },
    "extensionBundle": { "id": "Microsoft.Azure.Functions.ExtensionBundle", "version": "[4.*, 5.0.0)" }
  }
  ```
- **`api/local.settings.sample.json`** (실제 실행 전 `local.settings.json` 으로 복사, 원본은 gitignore):
  ```json
  {
    "IsEncrypted": false,
    "Values": {
      "FUNCTIONS_WORKER_RUNTIME": "node",
      "AzureWebJobsStorage": "",
      "STORAGE_CONNECTION_STRING": "UseDevelopmentStorage=true",
      "BEST_SCORES_TABLE": "BestScores"
    },
    "Host": { "CORS": "*" }
  }
  ```
  - `AzureWebJobsStorage` 를 비워두는 이유: HTTP 트리거만 쓰므로 불필요하고, 채우면 Blob/Queue 에뮬레이터(우리는 table 만 띄움)에 접속 시도하며 경고·지연 발생.
- **`api/vitest.config.ts`**:
  ```ts
  import { defineConfig } from 'vitest/config';
  export default defineConfig({ test: { include: ['test/**/*.test.ts'], environment: 'node' } });
  ```
- **`api/.funcignore`**: `*.ts`, `!dist/**`, `test/`, `tsconfig.json`, `vitest.config.ts`, `local.settings*.json`, `.vscode/` 각 한 줄.

### I04. 점수 공식 / 결과 검증 모듈 (서버·클라 공유)

- Related Files:
  - `api/src/domain/scoring.ts` :: `calculateScore`, `isValidGameResult`, `GameResult`, 상수 — 점수 단일 진실 원천; new
  - `api/test/domain/scoring.test.ts` :: — 단위 테스트; new

#### Details
- **공유 제약 (CRITICAL)**: `api/src/domain/` 아래 파일은 P02 클라이언트가 Vite 별칭 `@shared/*` 로 직접 import 한다. 따라서 이 폴더의 파일은 **Node 전용 API(`process`, `Buffer`, `fs`), `@azure/*` 패키지, 다른 폴더 import 를 절대 쓰지 않는다**. 순수 TS 만.
- **Signatures & Types**:
  ```ts
  export const KILL_POINTS = 1;
  export const SURVIVAL_POINTS_PER_SECOND = 10;
  export const MAX_KILLS = 1_000_000;
  export const MAX_SURVIVAL_MS = 86_400_000; // 24h

  export interface GameResult {
    kills: number;      // 정수, 0..MAX_KILLS
    survivalMs: number; // 정수, 0..MAX_SURVIVAL_MS
  }

  export function calculateScore(kills: number, survivalMs: number): number;
  export function isValidGameResult(value: unknown): value is GameResult;
  ```
- **Execution Flow / Logic**:
  1. `calculateScore`: `kills * KILL_POINTS + Math.floor(survivalMs / 1000) * SURVIVAL_POINTS_PER_SECOND` 반환. 입력 검증은 하지 않음(호출 전 `isValidGameResult` 로 거름).
  2. `isValidGameResult`: `value` 가 `null` 아닌 object 이고, `kills`·`survivalMs` 가 모두 `Number.isInteger` 이며 `0 <= kills <= MAX_KILLS`, `0 <= survivalMs <= MAX_SURVIVAL_MS` 일 때만 `true`. 추가 필드는 무시(허용). 문자열 숫자(`"5"`)는 `false`.
- **테스트 케이스** (`scoring.test.ts`):
  - `calculateScore(0, 0) === 0`
  - `calculateScore(5, 999) === 5` (1초 미만은 내림)
  - `calculateScore(5, 1000) === 15`
  - `calculateScore(12, 83_456) === 12 + 83*10 === 842`
  - `isValidGameResult({kills: 3, survivalMs: 1500}) === true`, 추가 필드 있어도 `true`
  - `false` 케이스: `null`, `undefined`, `[]`, `{}`, `{kills: -1, survivalMs: 0}`, `{kills: 1.5, survivalMs: 0}`, `{kills: '3', survivalMs: 0}`, `{kills: 0, survivalMs: MAX_SURVIVAL_MS + 1}`, `{kills: MAX_KILLS + 1, survivalMs: 0}`, `{kills: NaN, survivalMs: 0}`, `{kills: Infinity, survivalMs: 0}`

## Acceptance Criteria
- [ ] `.gitignore` 에 기존 `/.memory/current.md`, `/.agents` 줄이 남아 있고 신규 항목이 추가됨
- [ ] `npm install && npm --prefix api install` 성공 (전역 `func`/`swa` 없이 `api/node_modules/.bin/func`, `node_modules/.bin/swa`, `node_modules/.bin/azurite-table` 존재)
- [ ] `npm --prefix api run build` 성공, `api/dist/domain/scoring.js` 생성
- [ ] `npm --prefix api test` 에서 scoring 테스트 전부 통과
- [ ] `app/staticwebapps.config.json` 이 유효한 JSON
- [ ] `api/src/domain/scoring.ts` 에 Node/Azure import 없음

## Validation
- 모든 명령은 `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"` 적용 셸에서 실행
- `node -v` — `v22.` 로 시작
- `npm install && npm --prefix api install` — 오류·engines 경고 없이 완료
- `npm --prefix api run build && ls api/dist/domain/scoring.js` — 파일 존재
- `npm --prefix api test` — scoring.test.ts 전체 PASS
- `node -e "JSON.parse(require('fs').readFileSync('app/staticwebapps.config.json','utf8'))"` — 예외 없음
- `grep -nE "from '(node:|@azure|fs|path)" api/src/domain/*.ts` — 출력 없음

## Commit Message
```text
chore(scaffold): set up root tooling, SWA config and api project with scoring

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P01-backend-api
Task: T01-scaffold-and-scoring

- add root scripts orchestrating azurite, functions and swa emulator
- add tenant-restricted staticwebapps.config.json under app/
- scaffold Azure Functions v4 TypeScript project with vitest
- add shared scoring formula and game result validation with tests
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
