#!/usr/bin/env bash
set -euo pipefail

# Usage: ./deploy.sh <GITHUB_USER> <REPO_NAME> <FLY_REGION>
# Example: ./deploy.sh ayeitzfire gutlak-planner fra

GITHUB_USER="${1:-}"
REPO_NAME="${2:-gutlak-planner}"
FLY_REGION="${3:-fra}"

if [[ -z "$GITHUB_USER" ]]; then
  echo "Usage: $0 <GITHUB_USER> <REPO_NAME> <FLY_REGION>"
  exit 1
fi

echo "1) Kontrola, že gh a flyctl jsou nainstalovány a jste přihlášený..."
if ! command -v gh >/dev/null 2>&1; then
  echo "gh CLI nenalezen. Nainstalujte ho: https://cli.github.com/"
  exit 1
fi
if ! command -v flyctl >/dev/null 2>&1; then
  echo "flyctl nenalezen. Nainstalujte ho: https://fly.io/docs/hands-on/install-flyctl/"
  exit 1
fi

echo "2) Vytvářím GitHub repozitář ${GITHUB_USER}/${REPO_NAME}..."
gh repo create "${GITHUB_USER}/${REPO_NAME}" --public --confirm

echo "3) Inicializuji git a pushnu kód..."
git init
git checkout -b main || true
git add .
git commit -m "Initial commit - gutlak planner" || true
git remote add origin "git@github.com:${GITHUB_USER}/${REPO_NAME}.git" || true
git push -u origin main

echo "4) Inicializuji Fly aplikaci (no-deploy)..."
flyctl launch --name "${REPO_NAME}" --region "${FLY_REGION}" --no-deploy || true

echo "5) Vytvářím persistentní volume 'data'..."
flyctl volumes create data --size 1 --region "${FLY_REGION}" || true

echo "6) Nastavuji secrets (PASSWORD a TIMEZONE) na Fly..."
flyctl secrets set PASSWORD=gutlak TIMEZONE="Europe/Prague" || true

echo "7) Nasazuji aplikaci..."
flyctl deploy

echo "Hotovo! Aplikace nasazena jako ${REPO_NAME} na Fly (zkontrolujte URL pomocí: flyctl info -a ${REPO_NAME})"