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
