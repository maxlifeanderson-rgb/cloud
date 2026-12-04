# ERP Restaurante

Sistema de gestão para restaurantes, vendido como serviço (SaaS) para vários restaurantes ao mesmo tempo.
Cada restaurante vê só os próprios dados.

Módulos planejados: comandas para garçons, PDV (caixa), cozinha, cardápio, estoque com ficha técnica,
financeiro simples, relatórios e fiscal.

## Como o projeto é organizado

| Pasta | O que tem |
| --- | --- |
| `apps/web` | O site (Next.js + React + Tailwind). É o que garçom, caixa e cozinha usam. |
| `apps/api` | O servidor (NestJS). Guarda e protege os dados. |
| `packages/shared` | Regras e formatos usados pelos dois (dinheiro em R$, datas, perfis). |
| `docker-compose.yml` | Sobe o banco de dados (PostgreSQL) e o Redis no seu computador. |

## Regras importantes

- Dinheiro é sempre guardado em **centavos** (número inteiro). R$ 12,34 vira `1234`.
- Toda informação de negócio pertence a um restaurante (`restaurante_id`) e o banco impede que um restaurante veja outro.
- Senhas e chaves ficam no arquivo `.env`, nunca no código. O modelo está em `.env.example`.

## Como um restaurante fica isolado do outro

O banco (PostgreSQL) tem **Row Level Security** ligada em toda tabela de negócio. A cada requisição,
a API informa ao banco qual restaurante está logado, e o próprio banco esconde e bloqueia as linhas
dos outros. Mesmo que um dia exista um erro no código da API, o banco continua barrando o acesso.

O teste `apps/api/test/isolamento.e2e-spec.ts` prova isso: o restaurante A tenta ler, alterar, apagar
e gravar dados do restaurante B, e o banco recusa tudo. Esse teste também falha se alguém criar uma
tabela nova com `restaurante_id` e esquecer de ligar a proteção.

As ligações entre tabelas (ex.: produto → categoria) incluem o `restaurante_id`, então o banco também
impede que um produto aponte para a categoria de outro restaurante.

## Como rodar no seu computador

Você precisa ter instalado: [Node.js 22](https://nodejs.org), [pnpm](https://pnpm.io/installation) e [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
# 1. Baixar as dependências
pnpm install

# 2. Criar seu arquivo de configuração
cp .env.example .env

# 3. Subir o banco de dados e o Redis
docker compose up -d

# 4. Criar as tabelas no banco
pnpm db:migrar

# 5. Criar os dados de exemplo (2 restaurantes, usuários e cardápio)
pnpm db:exemplo

# 6. Ligar a API e o site
pnpm dev
```

Depois abra <http://localhost:3000>. A tela deve mostrar a data de hoje e a mensagem **"API ok"**.
Clique em **Entrar** e use um dos usuários de exemplo.

## Usuários de exemplo

Senha de todos: `senha123` (só para testes no seu computador).

| Perfil | Cantina da Praça | Bistrô Aurora |
| --- | --- | --- |
| Dono | `dono@cantina.exemplo` | `dono@bistro.exemplo` |
| Gerente | `gerente@cantina.exemplo` | `gerente@bistro.exemplo` |
| Caixa | `caixa@cantina.exemplo` | `caixa@bistro.exemplo` |
| Garçom | `garcom@cantina.exemplo` | `garcom@bistro.exemplo` |
| Cozinha | `cozinha@cantina.exemplo` | `cozinha@bistro.exemplo` |

## Auditoria

Toda alteração em cadastros fica registrada na tabela `auditoria`: quem mudou, o quê, quando, e como era
antes e depois. Senhas nunca aparecem nela. O sistema só consegue gravar e ler a auditoria; alterar ou
apagar é bloqueado pelo próprio banco.

## Perfis de acesso

Toda rota da API declara quais perfis podem usá-la. Uma rota que esquecer de declarar fica bloqueada
para todos, para nada ficar aberto por engano. A tabela de áreas por perfil está em
`packages/shared/src/perfis.ts`.

## Comandos úteis

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | Liga a API (porta 3001) e o site (porta 3000) |
| `pnpm db:migrar` | Cria ou atualiza as tabelas do banco |
| `pnpm db:exemplo` | Cria os dados de exemplo (pode rodar de novo, não duplica) |
| `pnpm test:tela` | Roda os testes de tela no navegador (depois de `pnpm build`) |
| `pnpm test` | Roda todos os testes automáticos |
| `pnpm lint` | Procura erros de estilo no código |
| `pnpm typecheck` | Confere os tipos do TypeScript |
| `pnpm build` | Gera a versão de produção |

Os mesmos testes rodam no GitHub a cada envio de código (aba **Actions** do repositório).

## Prévia online

Instruções para publicar no Railway em [`docs/publicar-railway.md`](docs/publicar-railway.md).
