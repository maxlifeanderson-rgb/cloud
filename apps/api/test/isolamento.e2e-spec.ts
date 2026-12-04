import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { SemRestauranteError, TenantService } from '../src/tenant/tenant.service';

/**
 * Prova que um restaurante nunca lê nem altera dados de outro.
 * Roda contra um PostgreSQL de verdade, com as migrações aplicadas.
 */
describe('Isolamento entre restaurantes (RLS)', () => {
  let prisma: PrismaService;
  let tenant: TenantService;
  let restauranteA: string;
  let restauranteB: string;
  let produtoB: string;

  function cnpjAleatorio() {
    return String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
  }

  async function criarRestauranteComProduto(nome: string) {
    const restaurante = await prisma.restaurante.create({ data: { nome, cnpj: cnpjAleatorio() } });
    const categoria = await prisma.categoria.create({
      data: { restauranteId: restaurante.id, nome: 'Bebidas' },
    });
    const produto = await prisma.produto.create({
      data: { restauranteId: restaurante.id, categoriaId: categoria.id, nome: `Suco ${nome}`, precoCentavos: 900 },
    });
    await prisma.usuario.create({
      data: {
        restauranteId: restaurante.id,
        nome: `Dono ${nome}`,
        email: `dono-${restaurante.id}@teste.local`,
        senhaHash: 'x',
        perfil: 'dono',
      },
    });
    return { restauranteId: restaurante.id, categoriaId: categoria.id, produtoId: produto.id };
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [PrismaModule] }).compile();
    await modulo.init();
    prisma = modulo.get(PrismaService);
    tenant = modulo.get(TenantService);

    restauranteA = (await criarRestauranteComProduto('A')).restauranteId;
    const b = await criarRestauranteComProduto('B');
    restauranteB = b.restauranteId;
    produtoB = b.produtoId;
  });

  afterAll(async () => {
    const ids = [restauranteA, restauranteB];
    await prisma.auditoria.deleteMany({ where: { restauranteId: { in: ids } } });
    await prisma.produto.deleteMany({ where: { restauranteId: { in: ids } } });
    await prisma.categoria.deleteMany({ where: { restauranteId: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { restauranteId: { in: ids } } });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('restaurante A só enxerga os próprios produtos, categorias, usuários e cadastro', async () => {
    const dados = await tenant.executar(
      async (tx) => ({
        produtos: await tx.produto.findMany(),
        categorias: await tx.categoria.findMany(),
        usuarios: await tx.usuario.findMany(),
        restaurantes: await tx.restaurante.findMany(),
      }),
      restauranteA,
    );

    expect(dados.produtos.length).toBeGreaterThan(0);
    expect(dados.produtos.every((p) => p.restauranteId === restauranteA)).toBe(true);
    expect(dados.categorias.every((c) => c.restauranteId === restauranteA)).toBe(true);
    expect(dados.usuarios.every((u) => u.restauranteId === restauranteA)).toBe(true);
    expect(dados.restaurantes.map((r) => r.id)).toEqual([restauranteA]);
  });

  it('restaurante A não encontra o produto de B nem buscando pelo id', async () => {
    const produto = await tenant.executar((tx) => tx.produto.findUnique({ where: { id: produtoB } }), restauranteA);
    expect(produto).toBeNull();
  });

  it('restaurante A não consegue alterar nem apagar dados de B', async () => {
    const alterados = await tenant.executar(
      (tx) => tx.produto.updateMany({ where: { id: produtoB }, data: { precoCentavos: 1 } }),
      restauranteA,
    );
    const apagados = await tenant.executar(
      (tx) => tx.produto.deleteMany({ where: { id: produtoB } }),
      restauranteA,
    );
    expect(alterados.count).toBe(0);
    expect(apagados.count).toBe(0);

    const original = await prisma.produto.findUniqueOrThrow({ where: { id: produtoB } });
    expect(original.precoCentavos).toBe(900);
  });

  it('restaurante A não consegue gravar dado em nome de B', async () => {
    const tentativa = tenant.executar(
      (tx) => tx.categoria.create({ data: { restauranteId: restauranteB, nome: 'Invasão' } }),
      restauranteA,
    );
    await expect(tentativa).rejects.toThrow(/row-level security/);
  });

  it('restaurante A não consegue mover um registro próprio para B', async () => {
    const tentativa = tenant.executar(async (tx) => {
      const categoria = await tx.categoria.findFirstOrThrow();
      return tx.categoria.update({ where: { id: categoria.id }, data: { restauranteId: restauranteB } });
    }, restauranteA);
    await expect(tentativa).rejects.toThrow(/row-level security/);
  });

  it('sem restaurante definido, a operação é recusada', async () => {
    await expect(tenant.executar((tx) => tx.produto.findMany())).rejects.toBeInstanceOf(SemRestauranteError);
  });

  it('o papel erp_app sem restaurante informado não enxerga nada', async () => {
    const produtos = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE erp_app');
      return tx.produto.findMany();
    });
    expect(produtos).toEqual([]);
  });

  it('auditoria não pode ser alterada nem apagada pelo sistema', async () => {
    await tenant.executar(
      (tx) =>
        tx.auditoria.create({
          data: { restauranteId: restauranteA, entidade: 'produto', entidadeId: 'x', acao: 'criar' },
        }),
      restauranteA,
    );
    const apagar = tenant.executar((tx) => tx.auditoria.deleteMany(), restauranteA);
    await expect(apagar).rejects.toThrow(/permission denied/);
  });

  it('toda tabela com restaurante_id tem RLS ligada e forçada', async () => {
    const tabelas = await prisma.$queryRaw<{ tabela: string; rls: boolean; forcada: boolean }[]>(Prisma.sql`
      SELECT c.relname AS tabela, c.relrowsecurity AS rls, c.relforcerowsecurity AS forcada
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND (c.relname = 'restaurante' OR EXISTS (
          SELECT 1 FROM information_schema.columns col
          WHERE col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'restaurante_id'
        ))
    `);
    expect(tabelas.length).toBeGreaterThanOrEqual(6);
    const semRls = tabelas.filter((t) => !t.rls || !t.forcada).map((t) => t.tabela);
    expect(semRls).toEqual([]);
  });
});
