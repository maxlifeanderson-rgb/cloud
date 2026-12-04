import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { CategoriaCardapio, ProdutoCardapio } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Cardápio', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@cardapio.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  let categoriaDeB: string;
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });

  const hamburguer = (categoriaId: string) => ({
    categoriaId,
    nome: 'X-Burguer',
    descricao: 'Pão, carne e queijo',
    precoCentavos: 2890,
    setorPreparo: 'cozinha',
    ncm: '2106.90.90',
    cfop: '5102',
    gruposAdicionais: [
      {
        nome: 'Ponto da carne',
        minimo: 1,
        maximo: 1,
        adicionais: [
          { nome: 'Mal passado', precoCentavos: 0 },
          { nome: 'Bem passado', precoCentavos: 0 },
        ],
      },
      { nome: 'Extras', minimo: 0, maximo: 3, adicionais: [{ nome: 'Bacon', precoCentavos: 500 }] },
    ],
  });

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Cardápio A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Cardápio B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    await prisma.usuario.createMany({
      data: (['dono', 'garcom', 'cozinha'] as const).map((perfil) => ({
        restauranteId: a.id,
        nome: perfil,
        email: email(perfil),
        senhaHash,
        perfil,
      })),
    });
    categoriaDeB = (await prisma.categoria.create({ data: { restauranteId: b.id, nome: 'Secreta' } })).id;
    for (const quem of ['dono', 'garcom', 'cozinha']) {
      const r = await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' });
      tokens[quem] = r.body.token;
    }
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.auditoria.deleteMany({ where });
    await prisma.adicional.deleteMany({ where });
    await prisma.grupoAdicional.deleteMany({ where });
    await prisma.produto.deleteMany({ where });
    await prisma.categoria.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  async function criarCategoria(nome: string) {
    const r = await http().post('/cardapio/categorias').set(como('dono')).send({ nome }).expect(201);
    return r.body.id as string;
  }

  it('dono monta categoria e produto com adicionais; garçom lê o cardápio', async () => {
    const lanches = await criarCategoria('Lanches');
    const r = await http().post('/cardapio/produtos').set(como('dono')).send(hamburguer(lanches)).expect(201);
    const produto = r.body as ProdutoCardapio;
    expect(produto.ncm).toBe('21069090');
    expect(produto.gruposAdicionais.map((g) => g.nome)).toEqual(['Ponto da carne', 'Extras']);

    const cardapio = (await http().get('/cardapio').set(como('garcom')).expect(200)).body as CategoriaCardapio[];
    const categoria = cardapio.find((c) => c.id === lanches)!;
    expect(categoria.produtos[0]!.nome).toBe('X-Burguer');
    expect(categoria.produtos[0]!.gruposAdicionais[1]!.adicionais[0]).toMatchObject({ nome: 'Bacon', precoCentavos: 500 });
  });

  it('editar troca preço, mantém adicionais com id e desativa os que saíram', async () => {
    const bebidas = await criarCategoria('Bebidas');
    const criado = (await http().post('/cardapio/produtos').set(como('dono')).send(hamburguer(bebidas))).body as ProdutoCardapio;
    const [ponto, extras] = criado.gruposAdicionais;

    const edicao = {
      ...hamburguer(bebidas),
      precoCentavos: 3190,
      gruposAdicionais: [
        {
          id: ponto!.id,
          nome: 'Ponto',
          minimo: 1,
          maximo: 1,
          adicionais: [{ id: ponto!.adicionais[0]!.id, nome: 'Mal passado', precoCentavos: 0 }],
        },
      ],
    };
    const editado = (await http().put(`/cardapio/produtos/${criado.id}`).set(como('dono')).send(edicao).expect(200))
      .body as ProdutoCardapio;
    expect(editado.precoCentavos).toBe(3190);
    expect(editado.gruposAdicionais).toHaveLength(1);
    expect(editado.gruposAdicionais[0]!.id).toBe(ponto!.id);
    expect(editado.gruposAdicionais[0]!.adicionais).toHaveLength(1);

    // O grupo "Extras" continua no banco, só desativado (histórico de pedidos).
    const extrasNoBanco = await prisma.grupoAdicional.findUniqueOrThrow({ where: { id: extras!.id } });
    expect(extrasNoBanco.ativo).toBe(false);

    const auditoria = await prisma.auditoria.findFirstOrThrow({ where: { entidadeId: criado.id, acao: 'alterar' } });
    expect((auditoria.antes as { precoCentavos: number }).precoCentavos).toBe(2890);
    expect((auditoria.depois as { precoCentavos: number }).precoCentavos).toBe(3190);
  });

  it('cozinha marca esgotado, mas não edita o produto', async () => {
    const pratos = await criarCategoria('Pratos');
    const p = (await http().post('/cardapio/produtos').set(como('dono')).send(hamburguer(pratos))).body as ProdutoCardapio;
    const r = await http()
      .patch(`/cardapio/produtos/${p.id}/disponibilidade`)
      .set(como('cozinha'))
      .send({ disponivel: false })
      .expect(200);
    expect(r.body.disponivel).toBe(false);
    await http().put(`/cardapio/produtos/${p.id}`).set(como('cozinha')).send(hamburguer(pratos)).expect(403);
    await http()
      .patch(`/cardapio/produtos/${p.id}/disponibilidade`)
      .set(como('garcom'))
      .send({ disponivel: true })
      .expect(403);
  });

  it('não deixa usar a categoria de outro restaurante', async () => {
    await http().post('/cardapio/produtos').set(como('dono')).send(hamburguer(categoriaDeB)).expect(404);
  });

  it('não aceita id de grupo de outro produto', async () => {
    const cat = await criarCategoria('Mistura');
    const p1 = (await http().post('/cardapio/produtos').set(como('dono')).send(hamburguer(cat))).body as ProdutoCardapio;
    const p2 = (await http().post('/cardapio/produtos').set(como('dono')).send(hamburguer(cat))).body as ProdutoCardapio;
    const roubado = { ...hamburguer(cat), gruposAdicionais: [{ ...p1.gruposAdicionais[0]!, adicionais: [{ nome: 'X', precoCentavos: 0 }] }] };
    await http().put(`/cardapio/produtos/${p2.id}`).set(como('dono')).send(roubado).expect(400);
  });

  it('recusa dados inválidos', async () => {
    const cat = await criarCategoria('Validação');
    await http()
      .post('/cardapio/produtos')
      .set(como('dono'))
      .send({ ...hamburguer(cat), precoCentavos: -5 })
      .expect(400);
    await http()
      .post('/cardapio/produtos')
      .set(como('dono'))
      .send({ ...hamburguer(cat), ncm: '123' })
      .expect(400);
  });

  it('categoria com produtos não pode ser apagada; vazia pode', async () => {
    const cheia = await criarCategoria('Cheia');
    const p = (await http().post('/cardapio/produtos').set(como('dono')).send(hamburguer(cheia))).body as ProdutoCardapio;
    await http().delete(`/cardapio/categorias/${cheia}`).set(como('dono')).expect(400);
    await http().delete(`/cardapio/produtos/${p.id}`).set(como('dono')).expect(204);
    await http().delete(`/cardapio/categorias/${cheia}`).set(como('dono')).expect(204);
    const cardapio = (await http().get('/cardapio').set(como('dono'))).body as CategoriaCardapio[];
    expect(cardapio.some((c) => c.id === cheia)).toBe(false);
  });

  it('o banco recusa produto apontando para categoria de outro restaurante, mesmo sem passar pela API', async () => {
    const tentativa = prisma.produto.create({
      data: { restauranteId: ids[0]!, categoriaId: categoriaDeB, nome: 'Fura', precoCentavos: 100 },
    });
    await expect(tentativa).rejects.toThrow(/Foreign key constraint/);
  });
});
