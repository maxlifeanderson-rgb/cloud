import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ComandaDetalhe, ResumoCaixa, VendaResposta } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Caixa (PDV)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@caixa.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });
  let prato: string; // R$ 45,00
  let refri: string; // R$ 7,00 sem preparo

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Caixa A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Caixa B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    const usuarios = [
      ['caixa', a.id, 'caixa'],
      ['garcom', a.id, 'garcom'],
      ['caixa_b', b.id, 'caixa'],
    ] as const;
    await prisma.usuario.createMany({
      data: usuarios.map(([nome, restauranteId, perfil]) => ({ restauranteId, nome, email: email(nome), senhaHash, perfil })),
    });
    const cat = await prisma.categoria.create({ data: { restauranteId: a.id, nome: 'Tudo' } });
    prato = (await prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome: 'Prato', precoCentavos: 4500 } })).id;
    refri = (
      await prisma.produto.create({
        data: { restauranteId: a.id, categoriaId: cat.id, nome: 'Refri', precoCentavos: 700, setorPreparo: 'nenhum' },
      })
    ).id;
    for (const [quem] of usuarios) {
      tokens[quem] = (await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' })).body.token;
    }
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.pagamento.deleteMany({ where });
    await prisma.venda.deleteMany({ where });
    await prisma.movimentoCaixa.deleteMany({ where });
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

  /** Comanda com 2 pratos e 1 refri já enviada: subtotal R$ 97,00. */
  const comandaPronta = async (enviar = true) => {
    const c = (await http().post('/comandas').set(como('garcom')).send({}).expect(201)).body as ComandaDetalhe;
    await http().post(`/comandas/${c.id}/itens`).set(como('garcom')).send({ produtoId: prato, quantidade: 2 }).expect(201);
    await http().post(`/comandas/${c.id}/itens`).set(como('garcom')).send({ produtoId: refri, quantidade: 1 }).expect(201);
    if (enviar) await http().post(`/comandas/${c.id}/enviar`).set(como('garcom')).expect(200);
    return c.id;
  };
  const cobrar = (comandaId: string, corpo: object, quem = 'caixa') =>
    http().post(`/caixa/comandas/${comandaId}/cobrar`).set(como(quem)).send(corpo);
  const atual = async (quem = 'caixa') =>
    ((await http().get('/caixa/atual').set(como(quem)).expect(200)).body as { caixa: ResumoCaixa | null }).caixa;

  it('sem caixa aberto não cobra; abre uma vez só; garçom não opera o caixa', async () => {
    const id = await comandaPronta();
    const semCaixa = await cobrar(id, { taxaServico: false, pagamentos: [{ forma: 'pix_manual', valorCentavos: 9700 }] });
    expect(semCaixa.status).toBe(400);
    expect(semCaixa.body.message).toBe('Abra o caixa primeiro');
    expect(await atual()).toBeNull();

    await http().get('/caixa/atual').set(como('garcom')).expect(403);
    const aberto = (await http().post('/caixa/abrir').set(como('caixa')).send({ valorInicialCentavos: 10000 }).expect(201))
      .body as ResumoCaixa;
    expect(aberto.dinheiroEsperadoCentavos).toBe(10000);
    expect(aberto.abertoPor).toBe('caixa');
    await http().post('/caixa/abrir').set(como('caixa')).send({ valorInicialCentavos: 0 }).expect(409);
  });

  it('cobra com 10%, desconto e conta dividida em dinheiro (com troco) e Pix', async () => {
    const id = await comandaPronta();
    // 9700 + 970 (10%) - 670 de desconto = 10000
    const errado = await cobrar(id, {
      taxaServico: true,
      descontoCentavos: 670,
      pagamentos: [{ forma: 'pix_manual', valorCentavos: 9000 }],
    });
    expect(errado.status).toBe(400);
    expect(errado.body.message).toMatch(/^Os pagamentos somam R\$\s90,00, mas a conta é R\$\s100,00$/);

    const venda = (
      await cobrar(id, {
        taxaServico: true,
        descontoCentavos: 670,
        pagamentos: [
          { forma: 'dinheiro', valorCentavos: 5000, recebidoCentavos: 6000 },
          { forma: 'pix_manual', valorCentavos: 5000 },
        ],
      }).expect(200)
    ).body as VendaResposta;
    expect(venda).toMatchObject({
      subtotalCentavos: 9700,
      taxaServicoCentavos: 970,
      descontoCentavos: 670,
      totalCentavos: 10000,
      trocoCentavos: 1000,
    });
    const comanda = await prisma.comanda.findUniqueOrThrow({ where: { id } });
    expect(comanda.status).toBe('fechada');
    expect((await cobrar(id, { taxaServico: false, pagamentos: [{ forma: 'pix_manual', valorCentavos: 9700 }] })).status).toBe(400);

    const caixa = (await atual())!;
    expect(caixa.porForma).toMatchObject({ dinheiro: 5000, pix_manual: 5000, cartao_credito: 0 });
    expect(caixa.dinheiroEsperadoCentavos).toBe(10000 + 5000); // troco saiu da gaveta junto
    expect(caixa.vendas).toBe(1);
  });

  it('item não enviado ou cancelado: bloqueia ou fica fora da conta', async () => {
    const pendente = await comandaPronta(false);
    const r = await cobrar(pendente, { taxaServico: false, pagamentos: [{ forma: 'pix_manual', valorCentavos: 9700 }] });
    expect(r.status).toBe(400);

    const id = await comandaPronta();
    const c = (await http().get(`/comandas/${id}`).set(como('caixa'))).body as ComandaDetalhe;
    const refriItem = c.itens.find((i) => i.nomeProduto === 'Refri')!;
    await http().post(`/comandas/${id}/itens/${refriItem.id}/cancelar`).set(como('caixa')).send({ motivo: 'cliente desistiu' }).expect(200);
    await cobrar(id, { taxaServico: false, pagamentos: [{ forma: 'cartao_debito', valorCentavos: 9000 }] }).expect(200);
  });

  it('duas cobranças da mesma comanda ao mesmo tempo: só uma passa', async () => {
    const id = await comandaPronta();
    const corpo = { taxaServico: false, pagamentos: [{ forma: 'cartao_credito', valorCentavos: 9700 }] };
    const respostas = await Promise.all([cobrar(id, corpo), cobrar(id, corpo)]);
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await prisma.venda.count({ where: { comandaId: id } })).toBe(1);
  });

  it('outro restaurante não vê o caixa nem cobra a comanda', async () => {
    expect(await atual('caixa_b')).toBeNull();
    await http().post('/caixa/abrir').set(como('caixa_b')).send({ valorInicialCentavos: 0 }).expect(201);
    const id = await comandaPronta();
    const r = await cobrar(id, { taxaServico: false, pagamentos: [{ forma: 'pix_manual', valorCentavos: 9700 }] }, 'caixa_b');
    expect(r.status).toBe(404);
    await http().post('/caixa/fechar').set(como('caixa_b')).send({ valorContadoCentavos: 0 }).expect(200);
  });

  it('sangria, suprimento e fechamento com diferença', async () => {
    const antes = (await atual())!;
    const sangriaDemais = await http()
      .post('/caixa/movimentos')
      .set(como('caixa'))
      .send({ tipo: 'sangria', valorCentavos: antes.dinheiroEsperadoCentavos + 1, motivo: 'banco' });
    expect(sangriaDemais.status).toBe(400);
    await http().post('/caixa/movimentos').set(como('caixa')).send({ tipo: 'sangria', valorCentavos: 8000, motivo: 'banco' }).expect(201);
    await http().post('/caixa/movimentos').set(como('caixa')).send({ tipo: 'suprimento', valorCentavos: 2000, motivo: 'troco' }).expect(201);
    const esperado = antes.dinheiroEsperadoCentavos - 8000 + 2000;

    const fechado = (
      await http().post('/caixa/fechar').set(como('caixa')).send({ valorContadoCentavos: esperado - 150, observacao: 'faltou' }).expect(200)
    ).body as ResumoCaixa;
    expect(fechado.dinheiroEsperadoCentavos).toBe(esperado);
    expect(fechado.diferencaCentavos).toBe(-150);
    expect(fechado.movimentos.map((m) => m.tipo)).toEqual(['sangria', 'suprimento']);
    expect(fechado.fechadoPor).toBe('caixa');
    expect(await atual()).toBeNull();
    await http().post('/caixa/fechar').set(como('caixa')).send({ valorContadoCentavos: 0 }).expect(400);

    const auditados = await prisma.auditoria.count({ where: { entidade: { in: ['caixa', 'venda'] }, restauranteId: ids[0] } });
    expect(auditados).toBeGreaterThanOrEqual(5);
  });
});
