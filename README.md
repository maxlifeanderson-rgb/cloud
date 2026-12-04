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

## Como rodar no seu computador

Você precisa ter instalado: [Node.js 22](https://nodejs.org), [pnpm](https://pnpm.io/installation) e [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
# 1. Baixar as dependências
pnpm install

# 2. Criar seu arquivo de configuração
cp .env.example .env

# 3. Subir o banco de dados e o Redis
docker compose up -d

# 4. Ligar a API e o site
pnpm dev
```

Depois abra <http://localhost:3000>. A tela deve mostrar a data de hoje e a mensagem **"API ok"**.

## Comandos úteis

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | Liga a API (porta 3001) e o site (porta 3000) |
| `pnpm test` | Roda todos os testes automáticos |
| `pnpm lint` | Procura erros de estilo no código |
| `pnpm typecheck` | Confere os tipos do TypeScript |
| `pnpm build` | Gera a versão de produção |

Os mesmos testes rodam no GitHub a cada envio de código (aba **Actions** do repositório).
