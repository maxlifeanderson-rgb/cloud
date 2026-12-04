/**
 * Dados de exemplo para desenvolvimento: 2 restaurantes, um usuário de cada perfil
 * em cada um e um cardápio pequeno. Pode rodar várias vezes (não duplica).
 *
 * Senha de todos os usuários de exemplo: senha123 (só para testes locais!).
 */
import { PrismaClient, type Perfil } from '@prisma/client';
import { hash } from 'bcryptjs';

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

    console.log(`✔ ${r.nomeFantasia}: usuários ${PERFIS.map((p) => `${p}@${r.slug}.exemplo`).join(', ')}`);
  }
  console.log(`Senha de todos: ${SENHA_EXEMPLO}`);
}

main()
  .catch((erro) => {
    console.error(erro);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
