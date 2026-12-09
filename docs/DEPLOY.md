> **Nao usado.** O projeto passou a rodar tudo no celular (ver docs/CONSTRUCAO.md). Guardado como referencia.

# Servidor na Hetzner

A API roda 24h numa VM da Hetzner (CAX11, ~€4/mes), **sem nenhuma porta aberta na internet**:
o servidor entra sozinho na sua rede Tailscale ao ser criado, e o celular e o PC falam com ele
so por la, com HTTPS.

## 1. Tailscale: chave para o servidor entrar na rede

Painel do Tailscale > **Settings > Keys > Generate auth key**: sem "Reusable", sem "Ephemeral",
expiracao de 1 dia. Copie a chave (`tskey-auth-...`). Ela so serve uma vez.

Ainda no painel: **DNS > HTTPS Certificates > Enable**.

## 2. Hetzner: conta, firewall e servidor

1. Crie a conta em https://accounts.hetzner.com/signUp (pode pedir foto de documento) e cadastre o cartao.
2. https://console.hetzner.cloud > **New project** `meus-gastos` > entre no projeto.
3. **Firewalls > Create Firewall** `fechado`: **apague as regras de entrada** (SSH e ICMP)
   e deixe sem nenhuma. Saida: deixe como esta.
4. **Servers > Add Server**:
   - Location: Nuremberg, Falkenstein ou Helsinki.
   - Image: **Ubuntu 24.04**.
   - Type: Shared vCPU > **Arm64 (Ampere) > CAX11**.
   - Networking: **Public IPv4** e IPv6 ligados (o GitHub precisa de IPv4).
   - SSH keys: pode pular (o e-mail com senha de root que a Hetzner manda nao serve para nada:
     root fica desligado e a porta esta fechada).
   - Firewalls: marque **fechado**.
   - Cloud config: cole o conteudo de `deploy/hetzner-cloud-config.yaml`, trocando
     `COLE_AQUI_A_AUTH_KEY_DO_TAILSCALE` pela chave do passo 1.
   - Name: `meus-gastos` > **Create & Buy now**.
5. Em 2 a 3 minutos o `meus-gastos` aparece em **Machines** no Tailscale.
   Nele: **... > Disable key expiry** (senao sai da rede a cada 180 dias).

## 3. Instalar a API (do PC, pelo Tailscale)

```bash
ssh ubuntu@meus-gastos 'mkdir -p ~/meus-gastos-env'
scp .env ubuntu@meus-gastos:meus-gastos-env/.env
scp data/meus-gastos.db ubuntu@meus-gastos:meus-gastos-env/meus-gastos.db   # leva historico e correcoes
ssh ubuntu@meus-gastos 'bash -s' -- git@github.com:<voce>/meus-gastos.git < deploy/server-setup.sh
```

Na primeira vez o script para com `DEPLOY_KEY_PENDENTE` e mostra uma chave publica:
cadastre-a como deploy key **somente leitura** do repositorio e rode o ultimo comando de novo.

```bash
gh repo deploy-key add <arquivo.pub> --title meus-gastos-server
```

## 4. Apontar o app para o servidor

App > Configuracoes > endereco `https://meus-gastos.<sua-tailnet>.ts.net`, token em branco
(mantem o atual) > **Testar e salvar**. No PC: pare o `npm run dev:api` e rode
`tailscale serve reset`.

## Dia a dia

| Comando (no PC) | O que faz |
|---|---|
| `npm run deploy` | atualiza o servidor com o codigo do GitHub e reinicia |
| `npm run backup:pull` | copia os backups criptografados do servidor para `backups/` |
| `npm run restore -- <arquivo>` | abre um backup em `data/restaurado-*.db` (nao mexe no banco em uso) |
| `ssh ubuntu@meus-gastos journalctl -u meus-gastos -n 50` | logs da API (sem valores) |

Backups: a API cria um por dia em `~/meus-gastos/backups` (AES-256-GCM, guarda 30).
**Guarde a `BACKUP_PASSPHRASE` num gerenciador de senhas**: sem ela, nenhum backup abre.
