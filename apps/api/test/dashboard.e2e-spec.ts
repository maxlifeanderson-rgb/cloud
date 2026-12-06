import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ComandaDetalhe, Dashboard, VendaResposta } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Dashboard', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@dashboard.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });
  let prato: string;
  let lanche: string;
  let mesa1: string;

  const abrir = async (itens: object[], mesaId?: string) => {
    const c = (await http().post('/comandas').set(como('garcom')).send(mesaId ? { mesaId } : {}).expect(201)).body as ComandaDetalhe;
    for (const item of itens) await http().post(`/comandas/${c.id}/itens`).set(como('garcom')).send(item).expect(201);
    return (await http().post(`/comandas/${c.id}/enviar`).set(como('garcom')).expect(200)).body as ComandaDetalhe;
  };
  const cobrar = async (c: ComandaDetalhe, forma: string, valorCentavos: number) =>
    (
      await http()
        .post(`/caixa/comandas/${c.id}/cobrar`)
        .set(como('caixa'))
        .send({ taxaServico: false, pagamentos: [{ forma, valorCentavos, ...(forma === 'dinheiro' ? { recebidoCentavos: valorCentavos } : {}) }] })
        .expect(200)
    ).body as VendaResposta;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Dashboard A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Dashboard B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    const usuarios = [
      ['dono', a.id, 'dono'],
      ['caixa', a.id, 'caixa'],
      ['garcom', a.id, 'garcom'],
      ['gerente_b', b.id, 'gerente'],
    ] as const;
    await prisma.usuario.createMany({
      data: usuarios.map(([nome, restauranteId, perfil]) => ({ restauranteId, nome, email: email(nome), senhaHash, perfil })),
    });
    const cat = await prisma.categoria.create({ data: { restauranteId: a.id, nome: 'Tudo' } });
    prato = (await prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome: 'Prato', precoCentavos: 3000 } })).id;
    lanche = (await prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome: 'Lanche', precoCentavos: 1000 } })).id;
    mesa1 = (await prisma.mesa.create({ data: { restauranteId: a.id, numero: 1 } })).id;
    await prisma.mesa.createMany({ data: [2, 3, 4].map((numero) => ({ restauranteId: a.id, numero })) });
    await prisma.insumo.create({ data: { restauranteId: a.id, nome: 'Queijo', unidade: 'kg', estoqueMinimo: 2 } });
    await prisma.insumo.create({ data: { restauranteId: b.id, nome: 'Tomate B', unidade: 'kg', estoqueMinimo: 2 } });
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
    await prisma.itemComandaAdicional.deleteMany({ where });
    await prisma.itemComanda.deleteMany({ where });
    await prisma.comanda.deleteMany({ where });
    await prisma.mesa.deleteMany({ where });
    await prisma.insumo.deleteMany({ where });
    await prisma.produto.deleteMany({ where });
    await prisma.categoria.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const ver = async (quem = 'dono') => (await http().get('/dashboard').set(como(quem)).expect(200)).body as Dashboard;

  it('sem movimento: tudo zerado e caixa fechado', async () => {
    const d = await ver();
    expect(d.vendasHoje).toEqual({ vendas: 0, totalCentavos: 0, ticketMedioCentavos: 0 });
    expect(d.porHora).toHaveLength(24);
    expect(d.ultimos7Dias).toHaveLength(7);
    expect(d.ultimos7Dias.at(-1)!.dia).toBe(d.hoje);
    expect(d.caixa).toEqual({ aberto: false, dinheiroNaGavetaCentavos: null, abertoPor: null });
    expect(d.agora.mesasTotal).toBe(4);
    expect(d.estoqueBaixo.insumos.map((i) => i.nome)).toEqual(['Queijo']);
  });

  it('vendas de hoje, comparação com a semana passada, produtos, formas e operação ao vivo', async () => {
    await http().post('/caixa/abrir').set(como('caixa')).send({ valorInicialCentavos: 10000 }).expect(201);
    const v1 = await cobrar(await abrir([{ produtoId: prato, quantidade: 2 }]), 'pix_manual', 6000);
    await cobrar(await abrir([{ produtoId: lanche, quantidade: 1 }]), 'dinheiro', 1000);
    const antiga = await cobrar(await abrir([{ produtoId: lanche, quantidade: 2 }]), 'cartao_credito', 2000);
    // Uma venda de exatamente 7 dias atrás (uma hora antes de agora) entra na comparação.
    await prisma.venda.update({ where: { id: antiga.id }, data: { criadoEm: new Date(Date.now() - 7 * 864e5 - 36e5) } });

    const aberta = await abrir([{ produtoId: prato, quantidade: 1 }], mesa1);
    await abrir([{ produtoId: lanche, quantidade: 3 }]);
    await http().post(`/comandas/${aberta.id}/pedir-conta`).set(como('garcom')).expect(200);
    // Um item enviado há 20 minutos está atrasado.
    await prisma.itemComanda.updateMany({ where: { comandaId: aberta.id }, data: { enviadoEm: new Date(Date.now() - 20 * 6e4) } });

    const d = await ver();
    expect(d.vendasHoje).toEqual({ vendas: 2, totalCentavos: 7000, ticketMedioCentavos: 3500 });
    expect(d.vendasSemanaPassada).toEqual({ vendas: 1, totalCentavos: 2000, ticketMedioCentavos: 2000 });
    expect(d.porHora.reduce((s, h) => s + h.hojeCentavos, 0)).toBe(7000);
    expect(d.porHora.reduce((s, h) => s + h.semanaPassadaCentavos, 0)).toBe(2000);
    expect(d.ultimos7Dias.at(-1)).toEqual({ dia: d.hoje, vendas: 2, totalCentavos: 7000 });
    expect(d.topProdutosHoje).toEqual([
      { produto: 'Prato', quantidade: 2, totalCentavos: 6000 },
      { produto: 'Lanche', quantidade: 1, totalCentavos: 1000 },
    ]);
    expect(d.formasHoje).toEqual([
      { forma: 'pix_manual', totalCentavos: 6000 },
      { forma: 'dinheiro', totalCentavos: 1000 },
    ]);
    expect(d.agora).toMatchObject({
      comandasAbertas: 2,
      valorEmAbertoCentavos: 6000,
      mesasOcupadas: 1,
      mesasTotal: 4,
      contasPedidas: 1,
      // Igual à tela da cozinha: os 3 itens das comandas já cobradas ainda não saíram de lá.
      itensNaCozinha: 5,
      itensAtrasados: 1,
    });
    expect(d.caixa).toEqual({ aberto: true, dinheiroNaGavetaCentavos: 11000, abertoPor: 'caixa' });
    expect(v1.totalCentavos).toBe(6000);
  });

  it('tempo médio de preparo dos itens prontos hoje', async () => {
    const c = await abrir([{ produtoId: prato, quantidade: 1 }]);
    const agora = Date.now();
    await prisma.itemComanda.updateMany({
      where: { comandaId: c.id },
      data: { status: 'pronto', enviadoEm: new Date(agora - 12 * 6e4), prontoEm: new Date(agora) },
    });
    expect((await ver()).agora.preparoMedioMin).toBe(12);
  });

  it('só dono e gerente veem, e cada restaurante vê só o seu', async () => {
    await http().get('/dashboard').set(como('garcom')).expect(403);
    await http().get('/dashboard').set(como('caixa')).expect(403);
    const b = await ver('gerente_b');
    expect(b.vendasHoje.vendas).toBe(0);
    expect(b.agora.comandasAbertas).toBe(0);
    expect(b.estoqueBaixo.insumos.map((i) => i.nome)).toEqual(['Tomate B']);
  });
});
