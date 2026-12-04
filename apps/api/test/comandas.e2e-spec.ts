import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ComandaDetalhe, MesaResposta } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Comandas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@comanda.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });
  let mesa1: string;
  let mesa2: string;
  let burguer: string;
  let agua: string;
  let esgotado: string;
  let pontoMal: string;
  let pontoBem: string;
  let bacon: string;
  let mesaDeB: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Comandas A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Comandas B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    await prisma.usuario.createMany({
      data: (['dono', 'garcom', 'caixa', 'cozinha'] as const).map((perfil) => ({
        restauranteId: a.id,
        nome: perfil,
        email: email(perfil),
        senhaHash,
        perfil,
      })),
    });
    const cat = await prisma.categoria.create({ data: { restauranteId: a.id, nome: 'Tudo' } });
    const mk = (nome: string, preco: number, extra: object = {}) =>
      prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome, precoCentavos: preco, ...extra } });
    burguer = (await mk('X-Burguer', 2890)).id;
    agua = (await mk('Água', 500, { setorPreparo: 'nenhum' })).id;
    esgotado = (await mk('Pudim', 1500, { disponivel: false })).id;
    const ponto = await prisma.grupoAdicional.create({
      data: { restauranteId: a.id, produtoId: burguer, nome: 'Ponto', minimo: 1, maximo: 1 },
    });
    const extras = await prisma.grupoAdicional.create({
      data: { restauranteId: a.id, produtoId: burguer, nome: 'Extras', minimo: 0, maximo: 2 },
    });
    pontoMal = (await prisma.adicional.create({ data: { restauranteId: a.id, grupoId: ponto.id, nome: 'Mal', precoCentavos: 0 } })).id;
    pontoBem = (await prisma.adicional.create({ data: { restauranteId: a.id, grupoId: ponto.id, nome: 'Bem', precoCentavos: 0 } })).id;
    bacon = (await prisma.adicional.create({ data: { restauranteId: a.id, grupoId: extras.id, nome: 'Bacon', precoCentavos: 500 } })).id;
    mesaDeB = (await prisma.mesa.create({ data: { restauranteId: b.id, numero: 1 } })).id;

    for (const quem of ['dono', 'garcom', 'caixa', 'cozinha']) {
      tokens[quem] = (await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' })).body.token;
    }
    mesa1 = (await http().post('/mesas').set(como('dono')).send({ numero: 1 }).expect(201)).body.id;
    mesa2 = (await http().post('/mesas').set(como('dono')).send({ numero: 2 }).expect(201)).body.id;
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.auditoria.deleteMany({ where });
    await prisma.itemComandaAdicional.deleteMany({ where });
    await prisma.itemComanda.deleteMany({ where });
    await prisma.comanda.updateMany({ where, data: { juntadaEmId: null } });
    await prisma.comanda.deleteMany({ where });
    await prisma.mesa.deleteMany({ where });
    await prisma.adicional.deleteMany({ where });
    await prisma.grupoAdicional.deleteMany({ where });
    await prisma.produto.deleteMany({ where });
    await prisma.categoria.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const abrir = async (mesaId: string | null, quem = 'garcom') =>
    (await http().post('/comandas').set(como(quem)).send({ mesaId }).expect(201)).body as ComandaDetalhe;
  const lancar = (comandaId: string, corpo: object, quem = 'garcom') =>
    http().post(`/comandas/${comandaId}/itens`).set(como(quem)).send(corpo);

  it('garçom abre mesa, lança itens com adicionais, envia e a cozinha recebe', async () => {
    const c = await abrir(mesa1);
    expect(c.numero).toBeGreaterThan(0);
    expect(c.mesa?.numero).toBe(1);

    const r = await lancar(c.id, {
      produtoId: burguer,
      quantidade: 2,
      observacao: 'sem cebola',
      adicionais: [pontoMal, bacon],
    }).expect(201);
    const item = (r.body as ComandaDetalhe).itens[0]!;
    expect(item.status).toBe('pendente');
    expect(item.totalCentavos).toBe((2890 + 500) * 2);
    await lancar(c.id, { produtoId: agua, quantidade: 1 }).expect(201);

    const enviada = (await http().post(`/comandas/${c.id}/enviar`).set(como('garcom')).expect(200)).body as ComandaDetalhe;
    const porProduto = Object.fromEntries(enviada.itens.map((i) => [i.nomeProduto, i.status]));
    expect(porProduto).toEqual({ 'X-Burguer': 'novo', 'Água': 'pronto' }); // água não passa pela cozinha
    expect(enviada.totalCentavos).toBe(6780 + 500);

    const mesas = (await http().get('/mesas').set(como('garcom')).expect(200)).body as MesaResposta[];
    expect(mesas.find((m) => m.id === mesa1)!.comandas[0]!.totalCentavos).toBe(7280);
  });

  it('confere as regras dos adicionais e o esgotado', async () => {
    const c = await abrir(null);
    expect(c.mesa).toBeNull();
    const semPonto = await lancar(c.id, { produtoId: burguer, quantidade: 1, adicionais: [] });
    expect(semPonto.status).toBe(400);
    expect(semPonto.body.message).toBe('Escolha pelo menos 1 em "Ponto"');
    const doisPontos = await lancar(c.id, { produtoId: burguer, quantidade: 1, adicionais: [pontoMal, pontoBem] });
    expect(doisPontos.body.message).toBe('Escolha no máximo 1 em "Ponto"');
    const deOutro = await lancar(c.id, { produtoId: agua, quantidade: 1, adicionais: [bacon] });
    expect(deOutro.body.message).toBe('Adicional não pertence a este produto');
    const acabou = await lancar(c.id, { produtoId: esgotado, quantidade: 1 });
    expect(acabou.body.message).toBe('Pudim está esgotado');
  });

  it('o preço fica congelado no item mesmo se o cardápio mudar depois', async () => {
    const c = await abrir(null);
    await lancar(c.id, { produtoId: agua, quantidade: 1 }).expect(201);
    await prisma.produto.update({ where: { id: agua }, data: { precoCentavos: 900 } });
    const depois = (await http().get(`/comandas/${c.id}`).set(como('garcom'))).body as ComandaDetalhe;
    expect(depois.itens[0]!.precoUnitCentavos).toBe(500);
    await prisma.produto.update({ where: { id: agua }, data: { precoCentavos: 500 } });
  });

  it('item pendente sai livre; enviado só cancela com motivo; em preparo só caixa/gerente/dono', async () => {
    const c = await abrir(null);
    const comItem = (await lancar(c.id, { produtoId: burguer, quantidade: 1, adicionais: [pontoBem] })).body as ComandaDetalhe;
    const pendente = comItem.itens[0]!.id;
    await http().delete(`/comandas/${c.id}/itens/${pendente}`).set(como('garcom')).expect(200);

    const outro = (await lancar(c.id, { produtoId: burguer, quantidade: 1, adicionais: [pontoBem] })).body as ComandaDetalhe;
    const itemId = outro.itens[0]!.id;
    await http().post(`/comandas/${c.id}/enviar`).set(como('garcom')).expect(200);
    await http().delete(`/comandas/${c.id}/itens/${itemId}`).set(como('garcom')).expect(400);
    await http().post(`/comandas/${c.id}/itens/${itemId}/cancelar`).set(como('garcom')).send({ motivo: '' }).expect(400);

    await prisma.itemComanda.update({ where: { id: itemId }, data: { status: 'em_preparo' } });
    await http().post(`/comandas/${c.id}/itens/${itemId}/cancelar`).set(como('garcom')).send({ motivo: 'Cliente desistiu' }).expect(403);
    const cancelada = (
      await http().post(`/comandas/${c.id}/itens/${itemId}/cancelar`).set(como('caixa')).send({ motivo: 'Cliente desistiu' }).expect(200)
    ).body as ComandaDetalhe;
    expect(cancelada.itens[0]!.status).toBe('cancelado');
    expect(cancelada.totalCentavos).toBe(0);

    const auditoria = await prisma.auditoria.findFirstOrThrow({ where: { entidadeId: itemId }, include: { usuario: true } });
    expect(auditoria.usuario?.email).toBe(email('caixa'));
    expect((auditoria.depois as { motivo: string }).motivo).toBe('Cliente desistiu');
  });

  it('transfere de mesa e junta duas comandas', async () => {
    const a = await abrir(mesa1);
    const b = await abrir(mesa2);
    await lancar(a.id, { produtoId: agua, quantidade: 1 }).expect(201);
    await lancar(b.id, { produtoId: agua, quantidade: 2 }).expect(201);

    const transferida = (await http().post(`/comandas/${a.id}/transferir`).set(como('garcom')).send({ mesaId: mesa2 }).expect(200))
      .body as ComandaDetalhe;
    expect(transferida.mesa?.numero).toBe(2);

    const juntas = (await http().post(`/comandas/${b.id}/juntar`).set(como('garcom')).send({ comandaOrigemId: a.id }).expect(200))
      .body as ComandaDetalhe;
    expect(juntas.itens).toHaveLength(2);
    expect(juntas.totalCentavos).toBe(1500);
    const origem = await prisma.comanda.findUniqueOrThrow({ where: { id: a.id } });
    expect(origem.status).toBe('juntada');
    await lancar(a.id, { produtoId: agua, quantidade: 1 }).expect(400);
  });

  it('pedir conta trava novos itens; caixa reabre; garçom não reabre', async () => {
    const c = await abrir(mesa1);
    await lancar(c.id, { produtoId: agua, quantidade: 1 }).expect(201);
    await http().post(`/comandas/${c.id}/pedir-conta`).set(como('garcom')).expect(400); // há item não enviado
    await http().post(`/comandas/${c.id}/enviar`).set(como('garcom')).expect(200);
    const pedida = (await http().post(`/comandas/${c.id}/pedir-conta`).set(como('garcom')).expect(200)).body as ComandaDetalhe;
    expect(pedida.status).toBe('conta_pedida');
    await lancar(c.id, { produtoId: agua, quantidade: 1 }).expect(400);
    await http().post(`/comandas/${c.id}/reabrir`).set(como('garcom')).expect(403);
    await http().post(`/comandas/${c.id}/reabrir`).set(como('caixa')).expect(200);
  });

  it('cozinha não abre comanda; mesa de outro restaurante não existe', async () => {
    await http().post('/comandas').set(como('cozinha')).send({}).expect(403);
    await http().post('/comandas').set(como('garcom')).send({ mesaId: mesaDeB }).expect(404);
  });

  it('números de comanda não se repetem com aberturas ao mesmo tempo', async () => {
    const abertas = await Promise.all(Array.from({ length: 8 }, () => abrir(null)));
    const numeros = abertas.map((c) => c.numero);
    expect(new Set(numeros).size).toBe(8);
  });
});
