#!/usr/bin/env bash
# Prepara (ou atualiza) o servidor Ubuntu do Meus Gastos (Hetzner, usuario ubuntu criado pelo cloud-config). Idempotente: pode rodar de novo.
# Do PC:  ssh ubuntu@meus-gastos 'bash -s' -- git@github.com:<voce>/meus-gastos.git < deploy/server-setup.sh
# Antes: copiar o .env (e opcionalmente o banco) para ~/meus-gastos-env/ no servidor.
set -euo pipefail

REPO="${1:?informe a URL SSH do repositorio}"
APP_DIR="$HOME/meus-gastos"
KEY="$HOME/.ssh/meus_gastos_deploy"
STAGE="$HOME/meus-gastos-env"
say() { printf '\n==> %s\n' "$*"; }

say "Pacotes do sistema e atualizacoes automaticas de seguranca"
sudo DEBIAN_FRONTEND=noninteractive apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq git curl ca-certificates unattended-upgrades
sudo dpkg-reconfigure -f noninteractive unattended-upgrades
sudo timedatectl set-timezone America/Sao_Paulo

if [ "$(free -m | awk '/Mem:/{print $2}')" -lt 2000 ] && ! swapon --show | grep -q .; then
  say "Criando 2 GB de swap (VM com pouca memoria)"
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]; then
  say "Instalando Node.js 24"
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - >/dev/null
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs
fi
node -v

say "Chave de leitura do repositorio (deploy key)"
if [ ! -f "$KEY" ]; then
  ssh-keygen -t ed25519 -N "" -C "meus-gastos-server" -f "$KEY" >/dev/null
fi
mkdir -p ~/.ssh && chmod 700 ~/.ssh
grep -q "meus_gastos_deploy" ~/.ssh/config 2>/dev/null || cat >> ~/.ssh/config <<CFG
Host github.com
  IdentityFile $KEY
  IdentitiesOnly yes
CFG
chmod 600 ~/.ssh/config
ssh-keyscan -t ed25519 github.com 2>/dev/null >> ~/.ssh/known_hosts
sort -u -o ~/.ssh/known_hosts ~/.ssh/known_hosts
if ! git ls-remote "$REPO" >/dev/null 2>&1; then
  echo "DEPLOY_KEY_PENDENTE: $(cat "$KEY.pub")"
  exit 10
fi

say "Codigo"
if [ -d "$APP_DIR/.git" ]; then git -C "$APP_DIR" pull --ff-only -q; else git clone -q "$REPO" "$APP_DIR"; fi

say "Segredos e dados"
mkdir -p "$APP_DIR/data" "$APP_DIR/backups"
chmod 700 "$APP_DIR/data" "$APP_DIR/backups"
if [ -f "$STAGE/.env" ]; then mv "$STAGE/.env" "$APP_DIR/.env"; fi
if [ -f "$STAGE/meus-gastos.db" ]; then
  if [ -f "$APP_DIR/data/meus-gastos.db" ]; then
    mv "$APP_DIR/data/meus-gastos.db" "$APP_DIR/data/meus-gastos.db.antes-$(date +%Y%m%d%H%M%S)"
  fi
  mv "$STAGE/meus-gastos.db" "$APP_DIR/data/meus-gastos.db"
fi
rmdir "$STAGE" 2>/dev/null || true
[ -f "$APP_DIR/.env" ] || { echo "Falta o .env em $APP_DIR/.env"; exit 11; }
chmod 600 "$APP_DIR/.env" "$APP_DIR"/data/*.db* 2>/dev/null || true
# A API so escuta localmente; o acesso de fora e pelo tailscale serve (HTTPS).
sed -i 's/^HOST=.*/HOST=127.0.0.1/' "$APP_DIR/.env"
grep -q '^BACKUP_PASSPHRASE=.\{12,\}' "$APP_DIR/.env" || echo "AVISO: BACKUP_PASSPHRASE vazia: backup automatico desligado."

say "Dependencias da API (sem as do app mobile)"
cd "$APP_DIR"
npm ci --workspace @meus-gastos/api --workspace @meus-gastos/shared --no-audit --no-fund --loglevel=error

say "Servico systemd (inicia com o servidor e reinicia se cair)"
sudo tee /etc/systemd/system/meus-gastos.service >/dev/null <<UNIT
[Unit]
Description=Meus Gastos API
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
WorkingDirectory=$APP_DIR/apps/api
ExecStart=$APP_DIR/node_modules/.bin/tsx --env-file-if-exists=$APP_DIR/.env src/server.ts
Restart=always
RestartSec=5
UMask=0077
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=$APP_DIR/data $APP_DIR/backups

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now meus-gastos >/dev/null
sudo systemctl restart meus-gastos

say "HTTPS pela rede Tailscale"
sudo tailscale set --operator="$USER"
if ! tailscale serve --bg --https=443 http://127.0.0.1:3000 >/dev/null 2>&1; then
  echo "HTTPS_PENDENTE: ative 'HTTPS Certificates' em https://login.tailscale.com/admin/dns e rode de novo."
fi

say "Verificando"
for _ in $(seq 1 30); do curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:3000/health && echo
systemctl is-active meus-gastos
tailscale serve status 2>/dev/null | head -3 || true
