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

## Cozinha em tempo real

- A tela `/cozinha` (pensada para tablet) mostra os pedidos em três colunas: Novos, Em preparo e Prontos,
  com abas Tudo / Cozinha / Bar. Pedido com 15 minutos ou mais fica com o tempo em vermelho.
- Quando o garçom envia ou a cozinha muda um item, a API avisa pelo WebSocket (`/ws`, socket.io) e as telas
  buscam a fila de novo. O aviso não leva dados; a busca passa pelos perfis e pelo RLS. A cada 30 s a tela
  busca de qualquer jeito, caso a conexão caia.
- Etapas: novo → em preparo → pronto → entregue, sem pular. Só cozinha, gerente e dono mudam o preparo;
  garçom e caixa só marcam entregue.
- Impressão por setor: `apps/api/src/cozinha/impressora.ts`. Hoje só registra no log; para ligar uma
  impressora, crie outra classe com a interface `Impressora` e troque o provider no `cozinha.module.ts`.
- Os avisos ficam na memória do processo. Com mais de uma instância da API, trocar por Redis pub/sub.

## Caixa (PDV)

- Tela `/caixa` (dono, gerente e caixa): abre o caixa com o troco inicial, faz sangria e suprimento,
  mostra as comandas abertas (conta pedida primeiro) e fecha o caixa comparando o dinheiro contado com o esperado.
- Venda no balcão usa uma comanda sem mesa: lança os itens, envia para a cozinha e cobra.
- Cobrar (`/caixa/cobrar/:id`): taxa de serviço de 10% opcional (marcada para mesa), desconto, divisão da conta
  em partes iguais e vários pagamentos (dinheiro com troco, crédito, débito, Pix manual). A soma precisa bater com o total.
- Só um caixa aberto por restaurante. Caixa, vendas e pagamentos não podem ser apagados pelo app (o papel `erp_app` não tem DELETE).
- Dinheiro esperado na gaveta = troco inicial + suprimentos − sangrias + vendas em dinheiro.

## Estoque e ficha técnica

- Tela `/painel/estoque` (dono e gerente): insumos com saldo e mínimo, aviso de "repor" quando o saldo chega
  no mínimo (ou fica negativo, se o mínimo for zero), e a aba Fichas técnicas.
- O estoque só muda pela tabela `movimento_estoque` (o app só pode inserir; nunca alterar nem apagar).
  Saldo = soma dos movimentos. Tipos: entrada, perda, ajuste (vem da contagem: informa quanto tem e o sistema
  grava a diferença) e venda.
- Ficha técnica: quanto de cada insumo vai em 1 unidade do produto. Ao cobrar uma comanda no caixa, cada item
  (menos os cancelados) tira do estoque o que a ficha manda, na mesma transação da venda. A venda nunca é barrada por
  falta de estoque. Adicionais ainda não têm ficha.
- Quantidades trafegam como texto decimal ("0.150") e são gravadas como decimal(14,3), sem float.

## Relatórios

- Tela `/painel/relatorios` (dono e gerente), com período (hoje, 7 dias, 30 dias ou datas livres, até 1 ano):
  - Vendas: total, número de vendas, ticket médio, taxa de serviço; por dia, por forma de pagamento, por garçom
    (com os 10% de cada um) e por produto (valor dos itens, sem taxa e desconto; itens cancelados não entram).
  - Caixas: cada caixa aberto no período, com vendas e se o dinheiro bateu no fechamento (toque para ver o resumo completo).
  - Estoque baixo: insumos no mínimo ou abaixo.
- Os dias são cortados no fuso do restaurante (`restaurante.fuso_horario`). Venda às 23:30 conta no dia certo.
- Só consultas, sem tabelas novas; rodam na transação do restaurante, então o RLS também filtra o SQL.

## Dashboard (tela inicial do dono e do gerente)

- `GET /dashboard`: faturamento, vendas e ticket médio de hoje comparados com o mesmo dia da semana passada até o mesmo horário; vendas por hora; últimos 7 dias; mais vendidos e formas de pagamento de hoje; operação agora (comandas, mesas, contas pedidas, itens na cozinha e atrasados há 15 min ou mais, preparo médio); caixa e insumos abaixo do mínimo.
- A tela atualiza sozinha a cada minuto. Os dias são cortados no fuso do restaurante.
- Os dados de exemplo (`pnpm db:exemplo`) criam duas semanas de vendas na Cantina da Praça, só se ela ainda não tiver nenhuma venda.

## Visual

- Cor da marca laranja (`marca-50` a `marca-900` em `apps/web/src/app/globals.css`), fonte Inter e ícones lucide-react.
- Todas as telas internas usam a moldura `components/casca.tsx`: menu lateral no computador e menu de gaveta no celular.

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
