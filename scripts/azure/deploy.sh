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
