#!/usr/bin/env bash
# Atualiza o servidor com o codigo mais recente do GitHub. Do PC: npm run deploy
set -euo pipefail
cd "$HOME/meus-gastos"
git pull --ff-only -q
npm ci --workspace @meus-gastos/api --workspace @meus-gastos/shared --no-audit --no-fund --loglevel=error
sudo systemctl restart meus-gastos
for _ in $(seq 1 30); do curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:3000/health && echo
git log --oneline -1
