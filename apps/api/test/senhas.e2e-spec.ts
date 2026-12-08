import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ComandaDetalhe, PainelSenhas, PedidoFila } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Senhas do balcão', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@senhas.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });
  let restauranteA: string;
  let mesa: string;
  let burguer: string;
  let refri: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Senhas A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Senhas B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    restauranteA = a.id;
    const usuarios = [
      ['caixa', a.id, 'caixa'],
      ['garcom', a.id, 'garcom'],
      ['cozinha', a.id, 'cozinha'],
      ['caixa_b', b.id, 'caixa'],
      ['cozinha_b', b.id, 'cozinha'],
    ] as const;
    await prisma.usuario.createMany({
      data: usuarios.map(([nome, restauranteId, perfil]) => ({ restauranteId, nome, email: email(nome), senhaHash, perfil })),
    });
    mesa = (await prisma.mesa.create({ data: { restauranteId: a.id, numero: 7 } })).id;
    const cat = await prisma.categoria.create({ data: { restauranteId: a.id, nome: 'Tudo' } });
    const mk = (nome: string, setorPreparo: 'cozinha' | 'nenhum') =>
      prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome, precoCentavos: 1000, setorPreparo } });
    burguer = (await mk('X-Burguer', 'cozinha')).id;
    refri = (await mk('Refri', 'nenhum')).id;

    for (const [quem] of usuarios) {
      tokens[quem] = (await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' })).body.token;
    }
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.auditoria.deleteMany({ where });
    await prisma.itemComanda.deleteMany({ where });
    await prisma.comanda.deleteMany({ where });
    await prisma.mesa.deleteMany({ where });
    await prisma.produto.deleteMany({ where });
    await prisma.categoria.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const vender = async (itens: string[], extra: object = { nomeCliente: 'Ana Paula' }, quem = 'caixa') => {
    const c = (await http().post('/comandas').set(como(quem)).send(extra).expect(201)).body as ComandaDetalhe;
    for (const produtoId of itens) await http().post(`/comandas/${c.id}/itens`).set(como(quem)).send({ produtoId, quantidade: 1 }).expect(201);
    if (itens.length > 0) await http().post(`/comandas/${c.id}/enviar`).set(como(quem)).expect(200);
    return c;
  };
  const painel = async (quem = 'cozinha') => (await http().get('/cozinha/senhas').set(como(quem)).expect(200)).body as PainelSenhas;

  it('pedido de balcão ganha senha em sequência; pedido de mesa não', async () => {
    const primeira = await vender([burguer], { nomeCliente: 'Ana Paula', paraViagem: false });
    const segunda = await vender([burguer], { paraViagem: true });
    expect(primeira.senha).toBeGreaterThan(0);
    expect(segunda.senha).toBe(primeira.senha! + 1);
    expect(segunda.paraViagem).toBe(true);
    const deMesa = await vender([], { mesaId: mesa, paraViagem: true }, 'garcom');
    expect(deMesa.senha).toBeNull();
    expect(deMesa.paraViagem).toBe(false);
  });

  it('senha recomeça em 1 no dia seguinte e é separada por restaurante', async () => {
    // Joga as senhas de hoje para ontem: a próxima volta a 1.
    await prisma.comanda.updateMany({ where: { restauranteId: restauranteA }, data: { abertaEm: new Date(Date.now() - 36 * 3600 * 1000) } });
    const hoje = await vender([]);
    expect(hoje.senha).toBe(1);
    const outro = await vender([], {}, 'caixa_b');
    expect(outro.senha).toBe(1);
  });

  it('painel mostra preparando, chamar marca pronto e entregar tira do painel', async () => {
    const c = await vender([burguer, refri]);
    let p = await painel();
    const naFila = p.preparando.find((s) => s.comandaId === c.id)!;
    expect(naFila.senha).toBe(c.senha);
    expect(naFila.nomeCliente).toBe('Ana Paula');
    expect(naFila.itens.map((i) => i.nome)).toEqual(['X-Burguer']); // refri não passa pela cozinha

    const fila = (await http().get('/cozinha/fila').set(como('cozinha')).expect(200)).body as PedidoFila[];
    expect(fila.find((f) => f.comandaId === c.id)?.senha).toBe(c.senha);

    const chamada = await http().post(`/cozinha/senhas/${c.id}/chamar`).set(como('cozinha')).expect(200);
    expect(chamada.body.senha).toBe(c.senha);
    p = await painel();
    expect(p.preparando.some((s) => s.comandaId === c.id)).toBe(false);
    expect(p.prontas[0]!.comandaId).toBe(c.id); // chamada mais recente primeiro
    expect(p.prontas[0]!.chamadaEm).toBeTruthy();

    await http().post(`/cozinha/senhas/${c.id}/entregar`).set(como('caixa')).expect(200);
    p = await painel();
    expect([...p.preparando, ...p.prontas].some((s) => s.comandaId === c.id)).toBe(false);
    await http().post(`/cozinha/senhas/${c.id}/entregar`).set(como('cozinha')).expect(400);
  });

  it('pedido só com itens sem preparo não aparece no painel', async () => {
    const c = await vender([refri]);
    const p = await painel();
    expect([...p.preparando, ...p.prontas].some((s) => s.comandaId === c.id)).toBe(false);
  });

  it('garçom e caixa não chamam senha; outro restaurante não vê nem chama', async () => {
    const c = await vender([burguer]);
    await http().get('/cozinha/senhas').set(como('garcom')).expect(403);
    await http().post(`/cozinha/senhas/${c.id}/chamar`).set(como('caixa')).expect(403);
    const outro = await painel('cozinha_b');
    expect([...outro.preparando, ...outro.prontas].some((s) => s.comandaId === c.id)).toBe(false);
    await http().post(`/cozinha/senhas/${c.id}/chamar`).set(como('cozinha_b')).expect(404);
  });
});
