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
