# Task: T03 Azure 로그인 · 셋업 · 배포 스크립트

## Status: done

## Goal
대상 회사 테넌트로 로그인만 하면 아래 세 명령으로 배포가 끝나게 한다.
```bash
npm run azure:login -- <tenant-id 또는 도메인> [subscription]
npm run azure:setup   # 처음 한 번 (다시 해도 안전)
npm run deploy        # 매번
```
- **로그인 분리**: Azure 로그인은 이 저장소의 `.azure/`에 따로 저장된다. 다른 폴더의 VS Code가 쓰는 `~/.azure` 로그인(`ms.kpc.or.kr`)은 건드리지 않는다.
- **이번 Task 범위**: 실제 Azure 호출 없이 `npm run deploy:dry`로 빌드·스테이징까지 검증한다. 리소스 생성은 비용 승인 뒤 사용자가 한다.

## Decision Summary
- D01(이 Mac 빌드 + `swa deploy`, 보스 그림 포함), D06(단일 테넌트, 테넌트 전체), D07(테넌트·구독은 로그인에서 읽음, 기본값은 설정 파일), D08(`AZURE_CONFIG_DIR`), D09(`node:20`).
- **테넌트 ID는 공개 저장소에 남기지 않는다.** `app/staticwebapp.config.json`의 `<TENANT_ID>`는 그대로 둔다. 배포 스테이징 사본(`.deploy/app/staticwebapp.config.json`)에만 채운다.
- **비밀값을 출력하지 않는다.** client secret, 연결 문자열, 배포 토큰은 변수로만 다룬다. 배포 토큰은 명령 인자 대신 환경 변수 `SWA_CLI_DEPLOYMENT_TOKEN`으로 넘긴다(프로세스 목록에 남지 않게).

## Implementation

### I01. 공통 설정 `scripts/azure/config.sh` (new)
```bash
#!/usr/bin/env bash
# Shared settings for the Azure scripts. Override any default with an env var, e.g.
#   AZ_RG=my-rg npm run azure:setup
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# this repo's own Azure CLI login (other folders keep using ~/.azure)
export AZURE_CONFIG_DIR="$REPO_ROOT/.azure"
export AZURE_CORE_COLLECT_TELEMETRY=false

: "${AZ_PREFIX:=dragonflight}"
: "${AZ_RG:=${AZ_PREFIX}-rg}"
: "${AZ_SWA_NAME:=${AZ_PREFIX}-swa}"
: "${AZ_SWA_LOCATION:=eastasia}"          # Static Web Apps has no koreacentral region
: "${AZ_STORAGE_LOCATION:=koreacentral}"
: "${AZ_APP_NAME:=Dragon Flight}"         # Entra App Registration display name
: "${BEST_SCORES_TABLE:=BestScores}"
: "${AZ_API_NODE:=20}"                    # matches app/staticwebapp.config.json platform.apiRuntime

say()  { printf '\033[1;36m▶ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m! %s\033[0m\n' "$*" >&2; }
die()  { printf '\033[1;31m✖ %s\033[0m\n' "$*" >&2; exit 1; }

require_login() {
  az account show -o none 2>/dev/null || die "Azure에 로그인되어 있지 않습니다. 먼저: npm run azure:login -- <tenant-id>"
  TENANT_ID="$(az account show --query tenantId -o tsv)"
  SUB_ID="$(az account show --query id -o tsv)"
  export TENANT_ID SUB_ID
}

# globally unique, 3-24 lowercase letters/digits, stable per subscription (so setup can run again)
storage_name() {
  local hash
  hash="$(printf '%s' "$SUB_ID" | shasum | cut -c1-8)"
  printf '%s%s' "$(printf '%s' "$AZ_PREFIX" | tr -cd 'a-z0-9' | cut -c1-16)" "$hash"
}
```

### I02. 로그인 `scripts/azure/login.sh` (new)
```bash
#!/usr/bin/env bash
# Logs this repo's Azure CLI profile (.azure/) into the target tenant.
#   npm run azure:login -- <tenant-id or domain> [subscription name or id]
source "$(dirname "$0")/config.sh"

TENANT="${1:-${AZ_TENANT:-}}"
[ -n "$TENANT" ] || die "사용법: npm run azure:login -- <tenant-id 또는 도메인> [구독]"

say "Azure 로그인 (테넌트 $TENANT, 프로필 $AZURE_CONFIG_DIR)"
az login --tenant "$TENANT" -o none
if [ -n "${2:-}" ]; then az account set --subscription "$2"; fi
az account show --query "{tenant:tenantId, subscription:name, user:user.name}" -o table
say "다른 구독을 쓰려면: npm run azure:login -- $TENANT <구독 이름>"
```

### I03. 셋업 `scripts/azure/setup.sh` (new, 다시 실행해도 안전)
```bash
#!/usr/bin/env bash
# One-time (re-runnable) Azure setup: resource group, storage, Static Web App (Standard),
# single-tenant Entra app registration + secret, SWA app settings. Prints no secrets.
source "$(dirname "$0")/config.sh"
require_login

ST_NAME="$(storage_name)"
say "테넌트 $TENANT_ID / 구독 $(az account show --query name -o tsv)"
say "리소스 그룹 $AZ_RG · SWA $AZ_SWA_NAME($AZ_SWA_LOCATION, Standard) · Storage $ST_NAME($AZ_STORAGE_LOCATION)"
if [ "${AZ_YES:-}" != "1" ]; then
  read -r -p "위 리소스를 만들거나 갱신합니다. SWA Standard는 월 약 9달러가 청구됩니다. 계속할까요? [y/N] " ok
  [ "$ok" = "y" ] || [ "$ok" = "Y" ] || die "취소했습니다."
fi

say "리소스 공급자 등록 (처음 한 번은 1~2분)"
az provider register --namespace Microsoft.Web --wait -o none
az provider register --namespace Microsoft.Storage --wait -o none

say "리소스 그룹"
az group create -n "$AZ_RG" -l "$AZ_STORAGE_LOCATION" -o none

say "Storage 계정 (랭킹 테이블)"
if ! az storage account show -n "$ST_NAME" -g "$AZ_RG" -o none 2>/dev/null; then
  az storage account create -n "$ST_NAME" -g "$AZ_RG" -l "$AZ_STORAGE_LOCATION" \
    --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 --allow-blob-public-access false -o none
fi
STORAGE_CONN="$(az storage account show-connection-string -n "$ST_NAME" -g "$AZ_RG" --query connectionString -o tsv)"

say "Static Web App (Standard)"
if ! az staticwebapp show -n "$AZ_SWA_NAME" -g "$AZ_RG" -o none 2>/dev/null; then
  az staticwebapp create -n "$AZ_SWA_NAME" -g "$AZ_RG" -l "$AZ_SWA_LOCATION" --sku Standard -o none
elif [ "$(az staticwebapp show -n "$AZ_SWA_NAME" -g "$AZ_RG" --query sku.name -o tsv)" != "Standard" ]; then
  az staticwebapp update -n "$AZ_SWA_NAME" -g "$AZ_RG" --sku Standard -o none
fi
HOST="$(az staticwebapp show -n "$AZ_SWA_NAME" -g "$AZ_RG" --query defaultHostname -o tsv)"
CALLBACK="https://$HOST/.auth/login/aad/callback"

say "Entra App Registration (이 테넌트만: AzureADMyOrg)"
APP_ID="$(az ad app list --display-name "$AZ_APP_NAME" --query '[0].appId' -o tsv)"
if [ -z "$APP_ID" ]; then
  APP_ID="$(az ad app create --display-name "$AZ_APP_NAME" --sign-in-audience AzureADMyOrg \
    --web-redirect-uris "$CALLBACK" --enable-id-token-issuance true --query appId -o tsv)" \
    || die "App Registration을 만들 권한이 없습니다. 테넌트 관리자에게 '애플리케이션 개발자' 역할을 요청하세요."
else
  az ad app update --id "$APP_ID" --web-redirect-uris "$CALLBACK" --enable-id-token-issuance true -o none
fi
az ad sp show --id "$APP_ID" -o none 2>/dev/null || az ad sp create --id "$APP_ID" -o none

say "client secret"
SECRET="$(az staticwebapp appsettings list -n "$AZ_SWA_NAME" -g "$AZ_RG" --query 'properties.AZURE_CLIENT_SECRET' -o tsv 2>/dev/null || true)"
if [ -z "$SECRET" ] || [ "${AZ_ROTATE_SECRET:-}" = "1" ]; then
  SECRET="$(az ad app credential reset --id "$APP_ID" --append --display-name swa --years 2 --query password -o tsv)"
  say "새 secret을 만들었습니다 (2년 뒤 만료: AZ_ROTATE_SECRET=1 npm run azure:setup 로 교체)"
fi

say "SWA 앱 설정 (값은 출력하지 않음)"
az staticwebapp appsettings set -n "$AZ_SWA_NAME" -g "$AZ_RG" -o none --setting-names \
  "AZURE_CLIENT_ID=$APP_ID" "AZURE_CLIENT_SECRET=$SECRET" \
  "STORAGE_CONNECTION_STRING=$STORAGE_CONN" "BEST_SCORES_TABLE=$BEST_SCORES_TABLE"

say "완료: https://$HOST"
say "다음: npm run deploy"
```
- **`appsettings set`에 네 값을 항상 함께 넣는다.** CLI 버전에 따라 `set`이 기존 설정을 통째로 바꿀 수 있어서, 하나라도 빠지면 지워질 수 있다. 기존 secret은 `appsettings list`에서 읽어 다시 넣는다.
- **`ad sp create`**: 테넌트 사용자가 로그인할 때 쓰는 서비스 주체를 미리 만들어 둔다.

### I04. 배포 `scripts/azure/deploy.sh` (new)
```bash
#!/usr/bin/env bash
# Builds the game (with the local boss art) and the API on this Mac, stages them in .deploy/,
# fills the tenant id into the staged staticwebapp.config.json and deploys with the SWA CLI.
#   npm run deploy          # production
#   npm run deploy:dry      # build + stage only, no Azure calls
source "$(dirname "$0")/config.sh"
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
cd "$REPO_ROOT"

if [ "$DRY" = 1 ]; then
  TENANT_ID="$(az account show --query tenantId -o tsv 2>/dev/null || echo 00000000-0000-0000-0000-000000000000)"
else
  require_login
  az staticwebapp show -n "$AZ_SWA_NAME" -g "$AZ_RG" -o none 2>/dev/null || die "SWA가 없습니다. 먼저: npm run azure:setup"
fi

[ -f app/src/assets/boss/boss-dragon.png ] && [ -f app/src/assets/boss/waxball-1.png ] \
  || warn "보스 얼굴 그림이 없습니다: 도형/3색 공 보스로 배포됩니다 (app/src/assets/boss/)"

say "빌드 (게임 + API)"
npm --prefix app run build
npm --prefix api run build

say "스테이징 (.deploy/)"
rm -rf .deploy && mkdir -p .deploy/app .deploy/api
cp -R app/dist/. .deploy/app/
sed "s/<TENANT_ID>/$TENANT_ID/" app/staticwebapp.config.json > .deploy/app/staticwebapp.config.json
grep -q '<TENANT_ID>' .deploy/app/staticwebapp.config.json && die "테넌트 ID를 넣지 못했습니다"
cp api/host.json api/package-lock.json .deploy/api/
cp -R api/dist .deploy/api/dist
# runtime-only package.json: no build scripts / dev deps (the platform must not try to rebuild)
node -e '
  const p = require("./api/package.json");
  delete p.scripts; delete p.devDependencies;
  require("fs").writeFileSync(".deploy/api/package.json", JSON.stringify(p, null, 2));
'
npm --prefix .deploy/api ci --omit=dev --ignore-scripts --no-audit --no-fund

if [ "$DRY" = 1 ]; then
  say "dry-run: .deploy/ 준비 완료 (Azure 호출 없음)"
  echo "  app: $(find .deploy/app -type f | wc -l | tr -d ' ') files, png $(find .deploy/app -name '*.png' | wc -l | tr -d ' ')"
  echo "  api: $(ls .deploy/api | tr '\n' ' ')"
  exit 0
fi

say "배포 토큰 조회"
SWA_CLI_DEPLOYMENT_TOKEN="$(az staticwebapp secrets list -n "$AZ_SWA_NAME" -g "$AZ_RG" --query properties.apiKey -o tsv)"
export SWA_CLI_DEPLOYMENT_TOKEN

say "배포 (production)"
"$REPO_ROOT/node_modules/.bin/swa" deploy .deploy/app \
  --api-location .deploy/api --api-language node --api-version "$AZ_API_NODE" \
  --swa-config-location .deploy/app --env production

HOST="$(az staticwebapp show -n "$AZ_SWA_NAME" -g "$AZ_RG" --query defaultHostname -o tsv)"
say "완료: https://$HOST (회사 계정으로 로그인)"
```
- **`.deploy/api` 구성**: `host.json`, `package.json`(런타임용), `package-lock.json`, `dist/`, `node_modules/`(운영 의존성: `@azure/functions`, `@azure/data-tables`). `main`은 `dist/functions/*.js` 그대로다.
- **macOS sed**: `sed "s/…/…/" file > out`은 BSD/GNU 둘 다 동작한다(`-i`를 쓰지 않음).
- **swa CLI**: 루트 devDependency `@azure/static-web-apps-cli` 2.1.0, `node_modules/.bin/swa`. 확인한 플래그: `--api-location`, `--api-language`, `--api-version`, `--swa-config-location`, `--env`, `--deployment-token`(환경 변수 `SWA_CLI_DEPLOYMENT_TOKEN`으로 대체).

### I05. 루트 설정 파일
- **`package.json`(루트) `scripts`에 추가**(기존 키 유지):
  ```json
  "azure:login": "bash scripts/azure/login.sh",
  "azure:setup": "bash scripts/azure/setup.sh",
  "deploy": "bash scripts/azure/deploy.sh",
  "deploy:dry": "bash scripts/azure/deploy.sh --dry-run"
  ```
- **`.gitignore`**: `.env.*` 줄 다음에 넣는다.
  ```
  # this repo's own Azure CLI login (tokens) and the deploy staging folder
  /.azure/
  /.deploy/
  ```
- **`.vscode/settings.json`**(new, 커밋함, 비밀 없음):
  ```json
  {
    // this folder's terminals use the repo's own Azure CLI login (.azure/), separate from other projects
    "terminal.integrated.env.osx": { "AZURE_CONFIG_DIR": "${workspaceFolder}/.azure" },
    "terminal.integrated.env.linux": { "AZURE_CONFIG_DIR": "${workspaceFolder}/.azure" }
  }
  ```
  적용 시점: VS Code에서 **새로 연 터미널**부터다(이미 열린 터미널은 그대로).
- 스크립트 실행 권한: `chmod +x scripts/azure/*.sh`. npm 스크립트는 `bash …`로 부르므로 없어도 된다.

## Acceptance Criteria
- [ ] `npm run deploy:dry`가 Azure 로그인 없이 성공한다.
  - `.deploy/app`에 게임과 보스 그림(`waxball-1-*.png` 등)이 있다.
  - `.deploy/app/staticwebapp.config.json`에 `<TENANT_ID>`가 없다.
  - `.deploy/api`에 `dist/functions/*.js`, `node_modules/@azure/functions`, `node_modules/@azure/data-tables`가 있고, `package.json`에 `scripts`가 없다.
- [ ] 저장소의 `app/staticwebapp.config.json`은 `<TENANT_ID>` 그대로다.
- [ ] `.azure/`, `.deploy/`가 git에 잡히지 않는다(`git status`).
- [ ] 스크립트가 secret·연결 문자열·토큰을 출력하지 않는다(코드 리뷰로 확인: `echo`/`say`에 해당 변수 없음).

## Validation
- `bash -n scripts/azure/config.sh scripts/azure/login.sh scripts/azure/setup.sh scripts/azure/deploy.sh` — 문법 오류 없음.
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm run deploy:dry` — 성공.
- 이어서 확인:
  ```bash
  ls .deploy/app/assets | grep -c waxball
  grep -c '<TENANT_ID>' .deploy/app/staticwebapp.config.json || true
  ls .deploy/api/node_modules/@azure
  node -e 'console.log(Object.keys(require("./.deploy/api/package.json")))'
  ```
  기대값: waxball 5, `0`, `data-tables functions`(+ 하위 의존성), `scripts` 없음.
- `git status --short` — `.azure/`, `.deploy/` 안 보임.
- `npm run azure:login`(인자 없이) — 사용법 안내 후 종료 코드 1. 실제 로그인은 하지 않는다.

## Commit Message
```text
feat(deploy): Azure login, setup and deploy scripts for the company tenant

Plan: 2026-12-21-azure-entra-deploy
Phase: P01-azure-entra-deploy
Task: T03-azure-scripts

- azure:login keeps this repo's Azure CLI login in .azure/ (AZURE_CONFIG_DIR),
  apart from other projects; VS Code terminals here use it too
- azure:setup (re-runnable): resource group, storage, Static Web App Standard,
  single-tenant Entra app + secret, app settings; prints no secrets
- deploy builds on this Mac (boss art included), stages app + API in .deploy/,
  fills the tenant id only into the staged config and runs swa deploy;
  deploy:dry stops before Azure
```

## 실행 중 바뀐 점
- 청사진 코드 그대로. 추가 확인:
  - `swa deploy` 플래그는 가짜 토큰(`SWA_CLI_DEPLOYMENT_TOKEN=dummy`)으로 `--dry-run`을 돌려 확인했다. 플래그가 모두 받아들여졌고, 토큰 검증 단계에서 'deployment_token provided was invalid'로 멈췄다(예상대로). SWA CLI의 `--dry-run`도 배포 바이너리를 띄워 토큰을 검사하므로, 우리 `deploy:dry`는 swa를 부르기 전에 멈춘다.
  - 저장소 전용 프로필(`.azure/`)은 로그인 전이라 dry-run의 테넌트가 0으로 채워졌다. `~/.azure`의 ms.kpc.or.kr 로그인과 분리된 것을 확인했다.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
