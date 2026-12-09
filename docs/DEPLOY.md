# Servidor na Oracle Cloud (Always Free)

A API roda 24h numa VM gratuita da Oracle, **sem nenhuma porta aberta na internet**:
o celular e o PC falam com ela so pela rede Tailscale, com HTTPS.

## 1. Conta e VM (feito uma vez, no navegador)

1. Crie a conta em https://signup.cloud.oracle.com. Regiao: **Brazil East (Sao Paulo)**
   (nao da para trocar depois). Pede cartao so para verificacao; nao faca upgrade da conta.
2. Compute > Instances > **Create instance**:
   - Nome `meus-gastos`; imagem **Canonical Ubuntu 24.04**.
   - Shape: Ampere **VM.Standard.A1.Flex** com 1 OCPU e 6 GB (se der "out of capacity",
     use **VM.Standard.E2.1.Micro**). Ambos tem o selo "Always Free".
   - Rede: deixe criar a VCN e a sub-rede publica, com IP publico.
   - SSH: **Generate a key pair for me** e baixe a chave privada
     (salve em `C:\Users\<voce>\.ssh\oracle-meus-gastos.key`).
3. Quando estiver "Running", copie o IP publico.

## 2. Tailscale na VM

No PowerShell do PC:

```powershell
ssh -i $HOME\.ssh\oracle-meus-gastos.key ubuntu@<IP-PUBLICO>
```

Dentro da VM:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --ssh --hostname=meus-gastos
```

Abra o link que aparecer e entre com a mesma conta do Tailscale. No painel
(https://login.tailscale.com/admin):

- **Machines > meus-gastos > Disable key expiry** (senao o servidor sai da rede a cada 180 dias).
- **DNS > HTTPS Certificates > Enable**.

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

## 4. Fechar a VM para a internet

Networking > Virtual cloud networks > (VCN) > Security > Default Security List:
**apague a regra de entrada da porta 22**. A partir dai so o Tailscale chega na VM
(`ssh ubuntu@meus-gastos` continua funcionando pelo Tailscale SSH).

## 5. Apontar o app para o servidor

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
