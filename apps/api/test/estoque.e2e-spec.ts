import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ComandaDetalhe, InsumoResposta, MovimentoEstoqueResposta } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Estoque e ficha técnica', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@estoque.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });
  let burguer: string;
  let carne: InsumoResposta;
  let pao: InsumoResposta;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Estoque A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Estoque B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    const usuarios = [
      ['gerente', a.id, 'gerente'],
      ['caixa', a.id, 'caixa'],
      ['gerente_b', b.id, 'gerente'],
    ] as const;
    await prisma.usuario.createMany({
      data: usuarios.map(([nome, restauranteId, perfil]) => ({ restauranteId, nome, email: email(nome), senhaHash, perfil })),
    });
    const cat = await prisma.categoria.create({ data: { restauranteId: a.id, nome: 'Lanches' } });
    burguer = (await prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome: 'Burguer', precoCentavos: 3000 } })).id;
    for (const [quem] of usuarios) {
      tokens[quem] = (await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' })).body.token;
    }
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.movimentoEstoque.deleteMany({ where });
    await prisma.fichaTecnica.deleteMany({ where });
    await prisma.insumo.deleteMany({ where });
    await prisma.pagamento.deleteMany({ where });
    await prisma.venda.deleteMany({ where });
    await prisma.caixa.deleteMany({ where });
    await prisma.auditoria.deleteMany({ where });
    await prisma.itemComanda.deleteMany({ where });
    await prisma.comanda.deleteMany({ where });
    await prisma.produto.deleteMany({ where });
    await prisma.categoria.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const movimentar = (corpo: object, quem = 'gerente') => http().post('/estoque/movimentos').set(como(quem)).send(corpo);
  const insumos = async (quem = 'gerente') =>
    (await http().get('/estoque/insumos').set(como(quem)).expect(200)).body as InsumoResposta[];

  it('cadastra insumos; nome repetido e perfil errado são barrados', async () => {
    carne = (await http().post('/estoque/insumos').set(como('gerente')).send({ nome: 'Carne moída', unidade: 'kg', estoqueMinimo: '2' }).expect(201)).body;
    pao = (await http().post('/estoque/insumos').set(como('gerente')).send({ nome: 'Pão de hambúrguer', unidade: 'un', estoqueMinimo: '10' }).expect(201)).body;
    expect(carne).toMatchObject({ saldo: '0', abaixoDoMinimo: true });
    await http().post('/estoque/insumos').set(como('gerente')).send({ nome: 'Carne moída', unidade: 'kg', estoqueMinimo: '0' }).expect(409);
    await http().get('/estoque/insumos').set(como('caixa')).expect(403);
    await http().post('/estoque/insumos').set(como('gerente')).send({ nome: 'X', unidade: 'kg', estoqueMinimo: '1,5' }).expect(400);
  });

  it('entrada, perda e contagem mudam o saldo só por movimentos, com decimais exatos', async () => {
    await movimentar({ insumoId: carne.id, tipo: 'entrada', quantidade: '5.5', custoUnitCentavos: 3990 }).expect(201);
    await movimentar({ insumoId: carne.id, tipo: 'perda', quantidade: '0.3' }).expect(400); // sem motivo
    await movimentar({ insumoId: carne.id, tipo: 'perda', quantidade: '0.3', motivo: 'estragou' }).expect(201);
    let atual = (await movimentar({ insumoId: carne.id, tipo: 'entrada', quantidade: '0.1' }).expect(201)).body as InsumoResposta;
    expect(atual.saldo).toBe('5.3');
    atual = (await movimentar({ insumoId: carne.id, tipo: 'contagem', quantidade: '5' }).expect(201)).body;
    expect(atual.saldo).toBe('5');
    expect(atual.abaixoDoMinimo).toBe(false);
    await movimentar({ insumoId: carne.id, tipo: 'contagem', quantidade: '5' }).expect(400); // nada a ajustar
    await movimentar({ insumoId: pao.id, tipo: 'entrada', quantidade: '12' }).expect(201);

    const movs = (await http().get(`/estoque/insumos/${carne.id}/movimentos`).set(como('gerente')).expect(200)).body as MovimentoEstoqueResposta[];
    expect(movs.map((m) => [m.tipo, m.quantidade])).toEqual([
      ['ajuste', '-0.3'],
      ['entrada', '0.1'],
      ['perda', '-0.3'],
      ['entrada', '5.5'],
    ]);
  });

  it('ficha técnica: venda dá baixa automática e o alerta de mínimo acende', async () => {
    await http()
      .put(`/estoque/fichas/${burguer}`)
      .set(como('gerente'))
      .send({ itens: [{ insumoId: carne.id, quantidade: '0.150' }, { insumoId: pao.id, quantidade: '1' }] })
      .expect(200);
    const ficha = (await http().get(`/estoque/fichas/${burguer}`).set(como('gerente')).expect(200)).body;
    expect(ficha.itens).toHaveLength(2);
    const todas = (await http().get('/estoque/fichas').set(como('gerente')).expect(200)).body;
    expect(todas.map((f: { produto: string }) => f.produto)).toEqual(['Burguer']);

    // Vende 3 burguers: 0,45 kg de carne e 3 pães.
    await http().post('/caixa/abrir').set(como('caixa')).send({ valorInicialCentavos: 0 }).expect(201);
    const c = (await http().post('/comandas').set(como('caixa')).send({}).expect(201)).body as ComandaDetalhe;
    await http().post(`/comandas/${c.id}/itens`).set(como('caixa')).send({ produtoId: burguer, quantidade: 3 }).expect(201);
    await http().post(`/comandas/${c.id}/enviar`).set(como('caixa')).expect(200);
    await http()
      .post(`/caixa/comandas/${c.id}/cobrar`)
      .set(como('caixa'))
      .send({ taxaServico: false, pagamentos: [{ forma: 'pix_manual', valorCentavos: 9000 }] })
      .expect(200);

    const depois = await insumos();
    const porNome = Object.fromEntries(depois.map((i) => [i.nome, i]));
    expect(porNome['Carne moída']!.saldo).toBe('4.55');
    expect(porNome['Pão de hambúrguer']).toMatchObject({ saldo: '9', abaixoDoMinimo: true });
    const movs = (await http().get(`/estoque/insumos/${pao.id}/movimentos`).set(como('gerente'))).body as MovimentoEstoqueResposta[];
    expect(movs[0]).toMatchObject({ tipo: 'venda', quantidade: '-3', comandaNumero: c.numero });
  });

  it('insumo em ficha não pode ser desativado; outro restaurante não vê nada', async () => {
    await http().delete(`/estoque/insumos/${pao.id}`).set(como('gerente')).expect(400);
    expect(await insumos('gerente_b')).toEqual([]);
    await movimentar({ insumoId: carne.id, tipo: 'entrada', quantidade: '1' }, 'gerente_b').expect(404);
    await http().get(`/estoque/fichas/${burguer}`).set(como('gerente_b')).expect(404);
  });
});
