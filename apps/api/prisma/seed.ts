/**
 * Dados de exemplo para desenvolvimento: 2 restaurantes, um usuário de cada perfil
 * em cada um e um cardápio pequeno. Pode rodar várias vezes (não duplica).
 *
 * Senha de todos os usuários de exemplo: senha123 (só para testes locais!).
 */
import { PrismaClient, type Perfil } from '@prisma/client';
import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';

const prisma = new PrismaClient();
const SENHA_EXEMPLO = 'senha123';

const RESTAURANTES = [
  {
    slug: 'cantina',
    nome: 'Cantina da Praça Ltda',
    nomeFantasia: 'Cantina da Praça',
    cnpj: '11222333000181',
    cidade: 'São Paulo',
    uf: 'SP',
    cardapio: {
      Pratos: [
        ['Lasanha à bolonhesa', 4890],
        ['Espaguete ao sugo', 3690],
        ['Filé à parmegiana', 5890],
      ],
      Bebidas: [
        ['Refrigerante lata', 700],
        ['Suco de laranja', 1100],
        ['Água sem gás', 500],
      ],
      Sobremesas: [['Pudim', 1500]],
    },
  },
  {
    slug: 'bistro',
    nome: 'Bistrô Aurora Ltda',
    nomeFantasia: 'Bistrô Aurora',
    cnpj: '44555666000181',
    cidade: 'Curitiba',
    uf: 'PR',
    cardapio: {
      Entradas: [['Bruschetta', 2900]],
      Principais: [
        ['Risoto de cogumelos', 6200],
        ['Salmão grelhado', 7400],
      ],
      Bebidas: [
        ['Taça de vinho tinto', 3200],
        ['Água com gás', 600],
      ],
    },
  },
] as const;

const GRUPOS_EXEMPLO: Record<string, { nome: string; minimo: number; maximo: number; adicionais: [string, number][] }> = {
  'Filé à parmegiana': {
    nome: 'Acompanhamento',
    minimo: 1,
    maximo: 1,
    adicionais: [
      ['Arroz e fritas', 0],
      ['Purê de batata', 0],
    ],
  },
  'Lasanha à bolonhesa': { nome: 'Extras', minimo: 0, maximo: 2, adicionais: [['Queijo extra', 600], ['Bacon', 800]] },
  'Salmão grelhado': {
    nome: 'Ponto',
    minimo: 1,
    maximo: 1,
    adicionais: [
      ['Ao ponto', 0],
      ['Bem passado', 0],
    ],
  },
};

/** Insumos de exemplo: [nome, unidade, mínimo, saldo inicial] e fichas técnicas por produto. */
const ESTOQUE_EXEMPLO: Record<
  string,
  { insumos: [string, 'un' | 'kg' | 'g' | 'l' | 'ml', string, string][]; fichas: Record<string, [string, string][]> }
> = {
  cantina: {
    insumos: [
      ['Massa de espaguete', 'kg', '2', '8'],
      ['Molho de tomate', 'l', '1', '5'],
      ['Queijo parmesão', 'kg', '0.5', '0.4'],
      ['Refrigerante lata', 'un', '24', '48'],
    ],
    fichas: {
      'Espaguete ao sugo': [['Massa de espaguete', '0.2'], ['Molho de tomate', '0.15'], ['Queijo parmesão', '0.02']],
      'Refrigerante lata': [['Refrigerante lata', '1']],
    },
  },
  bistro: {
    insumos: [
      ['Arroz arbóreo', 'kg', '2', '6'],
      ['Cogumelos', 'kg', '1', '1.5'],
      ['Água com gás', 'un', '12', '30'],
    ],
    fichas: {
      'Risoto de cogumelos': [['Arroz arbóreo', '0.12'], ['Cogumelos', '0.1']],
      'Água com gás': [['Água com gás', '1']],
    },
  },
};

const PERFIS: Perfil[] = ['dono', 'gerente', 'caixa', 'garcom', 'cozinha'];
const NOMES: Record<Perfil, string> = {
  dono: 'Dono',
  gerente: 'Gerente',
  caixa: 'Caixa',
  garcom: 'Garçom',
  cozinha: 'Cozinha',
};

async function main() {
  const senhaHash = await hash(SENHA_EXEMPLO, 10);

  for (const r of RESTAURANTES) {
    const restaurante = await prisma.restaurante.upsert({
      where: { cnpj: r.cnpj },
      update: {},
      create: { nome: r.nome, nomeFantasia: r.nomeFantasia, cnpj: r.cnpj, cidade: r.cidade, uf: r.uf },
    });

    for (const perfil of PERFIS) {
      const email = `${perfil}@${r.slug}.exemplo`;
      await prisma.usuario.upsert({
        where: { email },
        update: {},
        create: {
          restauranteId: restaurante.id,
          nome: `${NOMES[perfil]} ${r.nomeFantasia}`,
          email,
          senhaHash,
          perfil,
        },
      });
    }

    let ordem = 0;
    for (const [nomeCategoria, produtos] of Object.entries(r.cardapio)) {
      const categoria =
        (await prisma.categoria.findFirst({ where: { restauranteId: restaurante.id, nome: nomeCategoria } })) ??
        (await prisma.categoria.create({ data: { restauranteId: restaurante.id, nome: nomeCategoria, ordem } }));
      ordem++;
      for (const [nome, precoCentavos] of produtos) {
        const existe = await prisma.produto.findFirst({ where: { restauranteId: restaurante.id, nome } });
        if (!existe) {
          const ehBebida = nomeCategoria === 'Bebidas';
          const produto = await prisma.produto.create({
            data: {
              restauranteId: restaurante.id,
              categoriaId: categoria.id,
              nome,
              precoCentavos,
              setorPreparo: ehBebida ? 'bar' : 'cozinha',
              // Códigos fiscais apenas ilustrativos: confirme com o contador.
              ncm: ehBebida ? '22021000' : '21069090',
              cfop: '5102',
            },
          });
          const grupo = GRUPOS_EXEMPLO[nome];
          if (grupo) {
            const criado = await prisma.grupoAdicional.create({
              data: { restauranteId: restaurante.id, produtoId: produto.id, nome: grupo.nome, minimo: grupo.minimo, maximo: grupo.maximo },
            });
            await prisma.adicional.createMany({
              data: grupo.adicionais.map(([nomeAdicional, preco], ordem) => ({
                restauranteId: restaurante.id,
                grupoId: criado.id,
                nome: nomeAdicional,
                precoCentavos: preco,
                ordem,
              })),
            });
          }
        }
      }
    }
    for (let numero = 1; numero <= 10; numero++) {
      await prisma.mesa.upsert({
        where: { restauranteId_numero: { restauranteId: restaurante.id, numero } },
        update: {},
        create: { restauranteId: restaurante.id, numero },
      });
    }

    const estoque = ESTOQUE_EXEMPLO[r.slug];
    if (estoque) {
      for (const [nome, unidade, minimo, inicial] of estoque.insumos) {
        const existe = await prisma.insumo.findFirst({ where: { restauranteId: restaurante.id, nome } });
        if (existe) continue;
        const insumo = await prisma.insumo.create({
          data: { restauranteId: restaurante.id, nome, unidade, estoqueMinimo: minimo },
        });
        await prisma.movimentoEstoque.create({
          data: { restauranteId: restaurante.id, insumoId: insumo.id, tipo: 'entrada', quantidade: inicial, motivo: 'Estoque inicial' },
        });
      }
      for (const [nomeProduto, itens] of Object.entries(estoque.fichas)) {
        const produto = await prisma.produto.findFirst({ where: { restauranteId: restaurante.id, nome: nomeProduto } });
        if (!produto || (await prisma.fichaTecnica.count({ where: { produtoId: produto.id } })) > 0) continue;
        for (const [nomeInsumo, quantidade] of itens) {
          const insumo = await prisma.insumo.findFirstOrThrow({ where: { restauranteId: restaurante.id, nome: nomeInsumo } });
          await prisma.fichaTecnica.create({
            data: { restauranteId: restaurante.id, produtoId: produto.id, insumoId: insumo.id, quantidade },
          });
        }
      }
    }

    if (r.slug === 'cantina') await historicoDeVendas(restaurante.id);

    console.log(`✔ ${r.nomeFantasia}: usuários ${PERFIS.map((p) => `${p}@${r.slug}.exemplo`).join(', ')}`);
  }
  console.log(`Senha de todos: ${SENHA_EXEMPLO}`);
}

/** Gerador pseudoaleatório fixo: o histórico sai igual toda vez. */
function sorteador(semente: number) {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIAS_DE_HISTORICO = 14;
/** Vendas por hora num dia comum (almoço e jantar). */
const MOVIMENTO_POR_HORA: Record<number, number> = { 11: 2, 12: 6, 13: 5, 14: 2, 18: 2, 19: 4, 20: 6, 21: 5, 22: 2 };
/** Domingo..sábado: sexta e sábado são mais cheios. */
const PESO_DIA = [1.1, 0.6, 0.7, 0.8, 0.9, 1.3, 1.5];

/**
 * Duas semanas de vendas de exemplo (com caixa aberto e fechado em cada dia),
 * para o dashboard e os relatórios terem o que mostrar. Só roda se o restaurante
 * ainda não tem nenhuma venda. Não mexe no estoque.
 */
async function historicoDeVendas(restauranteId: string) {
  if ((await prisma.venda.count({ where: { restauranteId } })) > 0) return;
  const sortear = sorteador(42);
  const escolher = <T,>(lista: T[]) => lista[Math.floor(sortear() * lista.length)]!;
  const produtos = await prisma.produto.findMany({ where: { restauranteId, ativo: true } });
  const mesas = await prisma.mesa.findMany({ where: { restauranteId } });
  const garcom = await prisma.usuario.findFirstOrThrow({ where: { restauranteId, perfil: 'garcom' } });
  const caixa = await prisma.usuario.findFirstOrThrow({ where: { restauranteId, perfil: 'caixa' } });
  let numero = (await prisma.comanda.aggregate({ where: { restauranteId }, _max: { numero: true } }))._max.numero ?? 0;
  const formas = ['pix_manual', 'pix_manual', 'cartao_credito', 'cartao_credito', 'cartao_debito', 'dinheiro'] as const;

  const agora = Date.now();
  const hojeSp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(agora));
  // São Paulo está em UTC-3 (sem horário de verão).
  const emSp = (dia: string, hora: number, minuto = 0) => new Date(`${dia}T00:00:00Z`).getTime() + (hora + 3) * 36e5 + minuto * 6e4;

  const caixas: object[] = [];
  const comandas: object[] = [];
  const itens: object[] = [];
  const vendas: object[] = [];
  const pagamentos: object[] = [];

  for (let atras = DIAS_DE_HISTORICO; atras >= 0; atras--) {
    const dia = new Date(new Date(`${hojeSp}T12:00:00Z`).getTime() - atras * 864e5).toISOString().slice(0, 10);
    const abertura = emSp(dia, 10, 30);
    if (abertura > agora) continue;
    const fechamento = Math.min(emSp(dia, 23, 45), agora - 6e4);
    const caixaId = randomUUID();
    const peso = PESO_DIA[new Date(`${dia}T12:00:00Z`).getUTCDay()]!;
    let dinheiro = 0;

    for (const [hora, base] of Object.entries(MOVIMENTO_POR_HORA)) {
      const quantas = Math.round(base * peso * (0.7 + sortear() * 0.6));
      for (let k = 0; k < quantas; k++) {
        const fechadaEm = emSp(dia, Number(hora), Math.floor(sortear() * 60));
        if (fechadaEm >= fechamento) continue;
        const abertaEm = fechadaEm - (40 + Math.floor(sortear() * 50)) * 6e4;
        const comandaId = randomUUID();
        const mesa = sortear() < 0.85 ? escolher(mesas) : null;
        numero++;
        comandas.push({
          id: comandaId, restauranteId, numero, mesaId: mesa?.id ?? null, garcomId: garcom.id, status: 'fechada',
          abertaEm: new Date(abertaEm), contaPedidaEm: new Date(fechadaEm - 5 * 6e4), fechadaEm: new Date(fechadaEm),
        });
        let subtotal = 0;
        const usados = new Set<string>();
        const nItens = 1 + Math.floor(sortear() * 4);
        for (let j = 0; j < nItens; j++) {
          const produto = escolher(produtos);
          if (usados.has(produto.id)) continue;
          usados.add(produto.id);
          const quantidade = sortear() < 0.7 ? 1 : 2;
          subtotal += produto.precoCentavos * quantidade;
          const enviadoEm = abertaEm + 3 * 6e4;
          const prontoEm = enviadoEm + (8 + Math.floor(sortear() * 14)) * 6e4;
          itens.push({
            restauranteId, comandaId, produtoId: produto.id, nomeProduto: produto.nome, precoUnitCentavos: produto.precoCentavos,
            quantidade, setorPreparo: produto.setorPreparo, status: 'entregue', lancadoPorId: garcom.id,
            enviadoEm: new Date(enviadoEm), preparoEm: new Date(enviadoEm + 2 * 6e4), prontoEm: new Date(prontoEm),
            entregueEm: new Date(prontoEm + 2 * 6e4), criadoEm: new Date(abertaEm),
          });
        }
        const taxa = mesa ? Math.round(subtotal / 10) : 0;
        const total = subtotal + taxa;
        const vendaId = randomUUID();
        vendas.push({
          id: vendaId, restauranteId, caixaId, comandaId, operadorId: caixa.id, subtotalCentavos: subtotal,
          taxaServicoCentavos: taxa, descontoCentavos: 0, totalCentavos: total, criadoEm: new Date(fechadaEm),
        });
        const forma = escolher([...formas]);
        const recebido = forma === 'dinheiro' ? Math.ceil(total / 1000) * 1000 : null;
        if (forma === 'dinheiro') dinheiro += total;
        pagamentos.push({
          restauranteId, vendaId, forma, valorCentavos: total, recebidoCentavos: recebido,
          trocoCentavos: recebido === null ? 0 : recebido - total, criadoEm: new Date(fechadaEm),
        });
      }
    }
    const esperado = 20000 + dinheiro;
    caixas.push({
      id: caixaId, restauranteId, abertoPorId: caixa.id, abertoEm: new Date(abertura), valorInicialCentavos: 20000,
      fechadoPorId: caixa.id, fechadoEm: new Date(fechamento), valorEsperadoCentavos: esperado, valorContadoCentavos: esperado,
    });
  }

  await prisma.$transaction([
    prisma.caixa.createMany({ data: caixas as never }),
    prisma.comanda.createMany({ data: comandas as never }),
    prisma.itemComanda.createMany({ data: itens as never }),
    prisma.venda.createMany({ data: vendas as never }),
    prisma.pagamento.createMany({ data: pagamentos as never }),
  ]);
  console.log(`✔ Histórico de exemplo: ${vendas.length} vendas em ${caixas.length} dias`);
}

main()
  .catch((erro) => {
    console.error(erro);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
