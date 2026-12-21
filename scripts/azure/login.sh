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
