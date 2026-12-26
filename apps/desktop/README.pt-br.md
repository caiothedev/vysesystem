# VYSESYSTEM (DESKTOP) - ᴘᴛ

Aplicativo desktop do VYSESYSTEM para o caixa, feito com Electron, React e Vite ([electron-vite](https://electron-vite.org)). Roda no Windows, no macOS e no Linux.

O desktop não acessa o banco de dados: ele é um cliente da API do app web (`apps/web`), igual ao navegador. Por isso o web precisa estar rodando, localmente ou publicado.

## Rodando

Na raiz do monorepo, `npm run dev` sobe o web e o desktop juntos (o desktop espera o web responder na porta 3000). Para abrir só o desktop, com o web já rodando (`npm run dev:web`):

```bash
npm run dev:desktop
```

Entre com o mesmo usuário do web (no banco de demonstração: `caio` / `12345678`).

### Apontando para outro servidor

O app usa `http://localhost:3000` por padrão. Para trocar:

- **No build:** ajuste `MAIN_VITE_API_URL` no `.env` da raiz do monorepo (o mesmo do app web; veja o `.env.example` da raiz). O valor fica embutido no app gerado. Só variáveis com o prefixo `MAIN_VITE_` entram no app, então os segredos do web não vão junto.
- **Ao abrir o app:** defina a variável de ambiente `VYSE_API_URL`, que tem prioridade sobre a do build.

Em produção, use sempre uma URL `https://`.

### Modo quiosque

Para um computador dedicado ao caixa, abra o app com `--kiosk`: ele ocupa a tela inteira, sem bordas nem barra de título.

## Gerando o instalador

```bash
npm run dist:desktop
```

O instalador do sistema atual sai em `apps/desktop/release`: `.exe` (NSIS) no Windows, `.dmg` no macOS e `.AppImage` no Linux. Para gerar de outro sistema, use `npm run dist:win`, `dist:mac` ou `dist:linux` dentro de `apps/desktop`. Normalmente cada um precisa ser gerado no próprio sistema (ou num CI com runners de cada um). As configurações ficam em `electron-builder.yml`.

### Atualização automática

O app instalado verifica novas versões nas [Releases do GitHub](https://github.com/caiothedev/vysesystem/releases) ao abrir e a cada 4 horas (`src/main/updater.ts`, com `electron-updater`). A atualização é baixada em segundo plano e instalada quando o app é fechado, então o caixa nunca reinicia no meio de uma venda. Em modo de desenvolvimento nada é verificado; no app instalado, `VYSE_DISABLE_UPDATES=1` desliga a verificação.

Para publicar uma versão:

1. Atualize `version` em `apps/desktop/package.json` (ex.: `0.2.0`) e faça o commit.
2. Crie e envie a tag com a mesma versão:

   ```bash
   git tag desktop-v0.2.0 && git push origin desktop-v0.2.0
   ```

3. O workflow `.github/workflows/release-desktop.yml` gera os instaladores de Windows, macOS e Linux e os envia para um **rascunho** de release. Revise e publique o rascunho: só então os apps instalados recebem a atualização.

A URL da API embutida nos instaladores vem da variável do repositório `DESKTOP_API_URL` (Settings → Secrets and variables → Actions → Variables).

Limitações: no macOS a atualização automática só funciona com o app assinado e notarizado (o workflow hoje gera sem assinatura); no Linux, só no formato AppImage.

### Como as requisições funcionam

As telas usam as mesmas funções do web, vindas de `@vysesystem/api-client` (`getProducts`, `createSale`...). Em `src/renderer/src/main.tsx`, o transporte dessas funções é trocado por `window.vyse.api.request`, que manda a requisição por IPC para o processo principal. Lá, `src/main/api.ts`:

1. aceita só caminhos `/api/...` e os métodos HTTP conhecidos;
2. envia a requisição para a URL configurada, anexando o cookie de sessão;
3. guarda o novo token quando a API manda `Set-Cookie` no login, e o apaga no logout ou quando a sessão expira.

Assim o token nunca chega ao JavaScript da página (o mesmo papel do cookie `httpOnly` no navegador). A API do web não precisou de nenhuma mudança.

### Segurança

- A janela roda com `sandbox`, `contextIsolation` e sem `nodeIntegration`: a página não tem acesso ao Node nem ao `ipcRenderer`.
- O IPC só responde à página do próprio app. A navegação para outras origens é bloqueada, e links `https://` abrem no navegador padrão.
- O token é salvo com `safeStorage` (DPAPI no Windows, Keychain no macOS, libsecret no Linux). Sem um chaveiro disponível (ex.: Linux sem gnome-keyring/kwallet), a sessão vale só enquanto o app estiver aberto.
- O app abre uma única instância por computador.

### Caixa e NFC-e

Ao entrar sem caixa aberto, o app oferece abrir um (com o troco inicial). A barra no topo mostra o caixa aberto, as vendas e o dinheiro esperado na gaveta, com os botões de sangria, suprimento e fechamento; o fechamento pede o dinheiro contado e mostra a sobra ou a falta. São as mesmas rotas do web (`/api/cash-registers`), então um caixa aberto no desktop aparece no painel e vice-versa.

Depois de cada venda, o botão "Emitir NFC-e" emite a nota da venda; com a nota autorizada, o cupom impresso (F8) sai com número, chave de acesso e protocolo. Cancelamento e consulta de nota em processamento ficam no painel web, em Pedidos.

### Impressão do cupom

"Visualizar" (F8) abre a janela de impressão do sistema. "Térmica" manda o cupom direto para a impressora escolhida na lista (ou para a padrão do sistema), sem janela. As duas usam o driver de impressão do sistema (`src/main/printing.ts`).

### Vendas sem conexão

Se o servidor não responde, o caixa continua vendendo e envia as vendas quando a conexão volta (`src/main/offline.ts`):

- Com conexão, o processo principal guarda uma cópia do catálogo, do usuário logado e do caixa aberto. Sem conexão, a busca de produtos e a barra do caixa usam essa cópia.
- Cada venda é gravada numa fila criptografada no disco (`offline-sales.bin`, na pasta de dados do app) antes de a tela confirmá-la, e sobrevive ao fechamento do app e a uma queda de energia. No Windows, nos primeiros segundos da primeira execução a chave de criptografia ainda não está no disco, então a fila é gravada em texto e criptografada 15 segundos depois. Toda venda leva uma chave de idempotência: enviá-la duas vezes não a duplica.
- O app tenta de novo a cada 30 segundos, na ordem em que as vendas foram feitas, mantendo o preço cobrado e a hora da venda. Ela entra no caixa que estiver aberto no momento do envio.
- Uma venda recusada pelo servidor (ex.: o estoque acabou em outro caixa nesse meio-tempo) fica na lista com o motivo, para reenviar ou descartar.
- As vendas só são enviadas com o mesmo usuário e a mesma empresa que as fizeram.
- Não funcionam sem conexão: login, fiado, NFC-e, busca de clientes e abertura ou fechamento do caixa.

### Testes

`npm run test --workspace=vysesystem-desktop` cobre o processo principal (`src/main/*.test.ts`): validação das requisições, sessão, arquivos, impressão e a fila offline. O Electron é substituído por um stub, então o executável dele não é necessário.

### Próximos passos

- Abertura da gaveta e comandos ESC/POS nativos

by caiothedev<br />
#desktop