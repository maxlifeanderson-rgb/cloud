import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { CaixaDoPeriodo, ComandaDetalhe, RelatorioVendas, VendaResposta } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Relatórios', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@relatorio.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });
  let p1: string;
  let p2: string;
  let extra: string;
  const hojeSp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

  const vender = async (quem: string, itens: object[], cobranca: object, cancelarUltimo = false) => {
    const c = (await http().post('/comandas').set(como(quem)).send({}).expect(201)).body as ComandaDetalhe;
    for (const item of itens) await http().post(`/comandas/${c.id}/itens`).set(como(quem)).send(item).expect(201);
    const enviada = (await http().post(`/comandas/${c.id}/enviar`).set(como(quem)).expect(200)).body as ComandaDetalhe;
    if (cancelarUltimo) {
      const ultimo = enviada.itens.at(-1)!;
      await http().post(`/comandas/${c.id}/itens/${ultimo.id}/cancelar`).set(como('caixa')).send({ motivo: 'desistiu' }).expect(200);
    }
    return (await http().post(`/caixa/comandas/${c.id}/cobrar`).set(como('caixa')).send(cobranca).expect(200)).body as VendaResposta;
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Relatório A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Relatório B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    const usuarios = [
      ['gerente', a.id, 'gerente'],
      ['caixa', a.id, 'caixa'],
      ['garcom', a.id, 'garcom'],
      ['gerente_b', b.id, 'gerente'],
    ] as const;
    await prisma.usuario.createMany({
      data: usuarios.map(([nome, restauranteId, perfil]) => ({ restauranteId, nome, email: email(nome), senhaHash, perfil })),
    });
    const cat = await prisma.categoria.create({ data: { restauranteId: a.id, nome: 'Tudo' } });
    p1 = (await prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome: 'Prato', precoCentavos: 3000 } })).id;
    p2 = (await prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome: 'Lanche', precoCentavos: 1000 } })).id;
    const grupo = await prisma.grupoAdicional.create({ data: { restauranteId: a.id, produtoId: p2, nome: 'Extras', minimo: 0, maximo: 1 } });
    extra = (await prisma.adicional.create({ data: { restauranteId: a.id, grupoId: grupo.id, nome: 'Queijo', precoCentavos: 500 } })).id;
    for (const [quem] of usuarios) {
      tokens[quem] = (await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' })).body.token;
    }

    await http().post('/caixa/abrir').set(como('caixa')).send({ valorInicialCentavos: 0 }).expect(201);
    const s1 = await vender('garcom', [{ produtoId: p1, quantidade: 2 }], {
      taxaServico: true,
      pagamentos: [{ forma: 'pix_manual', valorCentavos: 6600 }],
    });
    const s2 = await vender(
      'garcom',
      [{ produtoId: p2, quantidade: 1, adicionais: [extra] }, { produtoId: p1, quantidade: 1 }],
      { taxaServico: false, pagamentos: [{ forma: 'dinheiro', valorCentavos: 1500, recebidoCentavos: 2000 }] },
      true,
    );
    const s3 = await vender('caixa', [{ produtoId: p1, quantidade: 1 }], {
      taxaServico: false,
      pagamentos: [{ forma: 'cartao_credito', valorCentavos: 3000 }],
    });
    // 09/11 às 23:30 e 10/11 às 00:30 no horário de São Paulo: testa o corte do dia no fuso certo.
    await prisma.venda.updateMany({ where: { id: { in: [s1.id, s2.id] } }, data: { criadoEm: new Date('2026-11-10T02:30:00Z') } });
    await prisma.venda.update({ where: { id: s3.id }, data: { criadoEm: new Date('2026-11-10T03:30:00Z') } });
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.pagamento.deleteMany({ where });
    await prisma.venda.deleteMany({ where });
    await prisma.caixa.deleteMany({ where });
    await prisma.auditoria.deleteMany({ where });
    await prisma.itemComandaAdicional.deleteMany({ where });
    await prisma.itemComanda.deleteMany({ where });
    await prisma.comanda.deleteMany({ where });
    await prisma.adicional.deleteMany({ where });
    await prisma.grupoAdicional.deleteMany({ where });
    await prisma.produto.deleteMany({ where });
    await prisma.categoria.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const vendas = async (de: string, ate: string, quem = 'gerente') =>
    (await http().get(`/relatorios/vendas?de=${de}&ate=${ate}`).set(como(quem)).expect(200)).body as RelatorioVendas;

  it('vendas por dia no fuso do restaurante, com totais e ticket médio', async () => {
    const r = await vendas('2026-11-09', '2026-11-10');
    expect(r.porDia).toEqual([
      { dia: '2026-11-09', vendas: 2, totalCentavos: 8100 },
      { dia: '2026-11-10', vendas: 1, totalCentavos: 3000 },
    ]);
    expect(r.totais).toEqual({
      vendas: 3,
      totalCentavos: 11100,
      ticketMedioCentavos: 3700,
      taxaServicoCentavos: 600,
      descontoCentavos: 0,
    });
    const so10 = await vendas('2026-11-10', '2026-11-10');
    expect(so10.totais.vendas).toBe(1);
  });

  it('por produto (sem cancelados, com adicionais), por garçom e por forma de pagamento', async () => {
    const r = await vendas('2026-11-09', '2026-11-10');
    expect(r.porProduto.map((p) => [p.produto, p.quantidade, p.totalCentavos])).toEqual([
      ['Prato', 3, 9000],
      ['Lanche', 1, 1500],
    ]);
    expect(r.porGarcom.map((g) => [g.garcom, g.vendas, g.totalCentavos, g.taxaServicoCentavos])).toEqual([
      ['garcom', 2, 8100, 600],
      ['caixa', 1, 3000, 0],
    ]);
    expect(Object.fromEntries(r.porForma.map((f) => [f.forma, f.totalCentavos]))).toEqual({
      pix_manual: 6600,
      cartao_credito: 3000,
      dinheiro: 1500,
    });
  });

  it('lista os caixas do período com as vendas de cada um', async () => {
    const caixas = (await http().get(`/relatorios/caixas?de=${hojeSp}&ate=${hojeSp}`).set(como('gerente')).expect(200))
      .body as CaixaDoPeriodo[];
    expect(caixas).toHaveLength(1);
    expect(caixas[0]).toMatchObject({ vendas: 3, totalVendasCentavos: 11100, fechadoEm: null, diferencaCentavos: null });
  });

  it('perfil, período inválido e isolamento', async () => {
    await http().get('/relatorios/vendas?de=2026-11-09&ate=2026-11-10').set(como('caixa')).expect(403);
    await http().get('/relatorios/vendas?de=2026-11-10&ate=2026-11-09').set(como('gerente')).expect(400);
    await http().get('/relatorios/vendas?de=10/11/2026&ate=2026-11-10').set(como('gerente')).expect(400);
    const deB = await vendas('2026-11-09', '2026-11-10', 'gerente_b');
    expect(deB.totais.vendas).toBe(0);
    expect(deB.porProduto).toEqual([]);
  });
});
