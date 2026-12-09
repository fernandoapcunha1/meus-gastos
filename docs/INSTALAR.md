# Instalar o app Minhas Finanças

O app roda **só no seu celular** (Android): seus dados ficam nele. Ninguém mais vê nada, nem
quem te passou o app. Depois de instalar, veja o [GUIA.md](GUIA.md) para aprender a usar.

- **Recebi o APK** (o caminho normal): parte 1. Não precisa de PC.
- **Quero conectar meu banco**: parte 2 (opcional).
- **Tenho o código e quero gerar meu próprio APK**: parte 3.

---

## 1. Recebi o APK

1. Abra o arquivo `.apk` no celular. O Android vai pedir para permitir "instalar apps
   desconhecidos" para o app onde o arquivo está (WhatsApp, Drive, Chrome...). Permita e instale.
2. Abra o **Minhas Finanças** e siga as boas-vindas: PIN, escolha entre conectar o banco ou
   seguir só com lançamentos manuais, suas contas e a senha do backup (guarde num gerenciador de
   senhas). Para conectar o banco, veja a parte 2.

**Versões novas:** a maioria chega sozinha (o app baixa e pede para reiniciar). Quando for
preciso um APK novo, quem te mandou o primeiro manda o novo: instale por cima e os dados continuam.
Se você trocar para um APK gerado por outra pessoa (ou por você, na parte 3), o Android não deixa
instalar por cima. Nesse caso, exporte um backup, desinstale, instale o novo e restaure.

## 2. Conectar o banco (opcional)

Precisa de uma conta **sua** na Pluggy. Nunca use as credenciais de outra pessoa. Dá para fazer
tudo pelo navegador do celular.

1. Crie uma conta em https://meu.pluggy.ai e conecte seus bancos (Nubank, Itaú, Bradesco...)
   pelo Open Finance. O app do banco vai pedir autorização.
2. Crie uma conta de desenvolvedor em https://dashboard.pluggy.ai e crie uma aplicação.
   Anote o **Client ID** e o **Client Secret**.
3. No dashboard, conecte o **MeuPluggy** à sua aplicação (pelo widget de conexão). Cada conexão
   gera um **item id**. Anote todos.
4. No app: **Configurações › Ou preencha manualmente**. Digite o Client ID, o Client Secret e os
   item ids (separados por vírgula) e salve. O app testa antes de salvar.

O Client Secret dá acesso aos seus dados bancários: guarde num gerenciador de senhas e não mande
por WhatsApp nem tire print.

A primeira sincronização baixa todo o histórico. Depois disso, os dados novos chegam com atraso:
a Pluggy atualiza cerca de uma vez por dia, então um Pix de hoje pode aparecer só amanhã. Você
pode continuar lançando à mão nas contas manuais ao mesmo tempo.

## 3. Gerar o seu próprio APK (quem tem o código)

Precisa de um PC com Node.js 24+ e Git, e de uma conta grátis em https://expo.dev.

```powershell
git clone <endereco-do-repositorio> meus-gastos
cd meus-gastos
npm install
npm run hooks                 # bloqueia commit de senhas por engano
npm test                      # opcional: confere se está tudo certo
```

No Windows, se o PowerShell bloquear o `npm`, use `npm.cmd` e `npx.cmd`, ou rode uma vez:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

O projeto está ligado à conta Expo de quem te passou o código. Em `apps/mobile/app.json`,
**apague** a linha `"owner": ...` e o bloco `"eas": { "projectId": ... }`. Depois:

```powershell
cd apps/mobile
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest init          # cria o projeto na sua conta
npx.cmd eas-cli@latest build -p android --profile preview
```

O build é grátis. Ele espera de 0 a 60 min na fila e leva mais 10 a 25 min. No fim aparece um
link: abra no celular, baixe o APK e siga a parte 1.

Para versões novas: `git pull` e rode só o `build` de novo.

### Opcional: configurar pelo PC com QR code

Se você usa a Pluggy, pode preencher o `.env` em vez de digitar as credenciais no celular:

```powershell
Copy-Item .env.example .env   # preencha PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_IDS
npm run pluggy:check          # deve listar suas contas, sem erro
npm run pair -- --sem-dados   # mostra o QR
```

No celular: **Configurações › Escanear QR do PC**.
