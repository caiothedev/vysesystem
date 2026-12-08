# VYSESYSTEM (MOBILE) - ᴘᴛ

App mobile do Vysesystem, feito com Expo e Expo Router, para acompanhar a loja pelo celular. Assim como o desktop, ele não acessa o banco: consome a API do app web.

## Rodando

Na raiz do monorepo, com o web rodando (`npm run dev:web`):

```bash
npm install
npm run dev:mobile
```

Depois abra no Expo Go (QR code), no emulador Android (`a`), no simulador iOS (`i`) ou no navegador (`w`).

### Endereço da API

O app lê `EXPO_PUBLIC_API_URL` do `.env` da raiz (padrão `http://localhost:3000`). Num celular de verdade `localhost` é o próprio celular, então use o endereço do computador na rede, por exemplo `EXPO_PUBLIC_API_URL=http://192.168.0.10:3000`. No emulador Android, o computador é `http://10.0.2.2:3000`.

## Login

O app entra com `POST /api/auth/token`, que devolve o mesmo token de sessão do cookie do web, e o envia no cabeçalho `Authorization: Bearer`. O token fica no `expo-secure-store` (na web, no `localStorage`). Sair, trocar a senha ou excluir a conta revoga o token, igual ao cookie. Quando a API responde 401, o app volta para a tela de login.

## Telas

| Aba | O que mostra | Quem vê |
| --- | --- | --- |
| Painel | Seu caixa, o faturamento de hoje/semana/mês e as últimas vendas | Todos (faturamento: proprietário e gerente) |
| Vendas | Faturamento por período, ticket médio, formas de pagamento e rankings | Proprietário e gerente |
| Pedidos | Todas as vendas, com busca, filtro por situação e rolagem infinita; abre os detalhes, onde dá para emitir a NFC-e | Todos |
| Fiscal | O fechamento do mês (receita bruta e líquida, devoluções, 12 meses) | Proprietário e gerente |
| Ajustes | Perfil, troca de empresa, versão do app e saída | Todos |

A API confere todas as permissões de novo; o app só esconde o que a função não pode ver.

## Organização

- `src/app/_layout.tsx`: layout raiz (fontes, TanStack Query, sessão e o Stack protegido)
- `src/app/login.tsx`, `src/app/(tabs)/` e `src/app/orders/[id].tsx`: telas
- `src/components/ui.tsx`: os componentes que seguem o [`DESIGN`](../../DESIGN.pt-br.md) (paleta escura, Geologica, cantos de 15px, bordas de 2px)
- `src/lib/`: tema, transporte da API, token de sessão, formatadores e permissões
- `babel.config.js` e `metro.config.js`: ajustes do monorepo (o expo-router fica no `node_modules` do app e o React é fixado na versão do app)
- `assets/images/`: ícone e splash

Os tipos de domínio vêm de `@vysesystem/types` e as chamadas à API de `@vysesystem/api-client`, os mesmos pacotes do web e do desktop.

by caiothedev<br />
#mobile