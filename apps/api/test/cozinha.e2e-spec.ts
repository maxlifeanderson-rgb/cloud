import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EVENTO_FILA_MUDOU, type ComandaDetalhe, type PedidoFila } from '@erp/shared';
import { hash } from 'bcryptjs';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Cozinha', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let url: string;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@cozinha.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const sockets: Socket[] = [];
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });
  let burguer: string;
  let chope: string;
  let agua: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.listen(0);
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    prisma = app.get(PrismaService);

    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Cozinha A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Cozinha B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    const usuarios = [
      ['garcom', a.id, 'garcom'],
      ['cozinha', a.id, 'cozinha'],
      ['caixa', a.id, 'caixa'],
      ['cozinha_b', b.id, 'cozinha'],
    ] as const;
    await prisma.usuario.createMany({
      data: usuarios.map(([nome, restauranteId, perfil]) => ({ restauranteId, nome, email: email(nome), senhaHash, perfil })),
    });
    const cat = await prisma.categoria.create({ data: { restauranteId: a.id, nome: 'Tudo' } });
    const mk = (nome: string, setorPreparo: 'cozinha' | 'bar' | 'nenhum') =>
      prisma.produto.create({ data: { restauranteId: a.id, categoriaId: cat.id, nome, precoCentavos: 1000, setorPreparo } });
    burguer = (await mk('X-Burguer', 'cozinha')).id;
    chope = (await mk('Chope', 'bar')).id;
    agua = (await mk('Água', 'nenhum')).id;

    for (const [quem] of usuarios) {
      tokens[quem] = (await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' })).body.token;
    }
  });

  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    const where = { restauranteId: { in: ids } };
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

  const pedir = async (itens: { produtoId: string; quantidade: number; observacao?: string }[]) => {
    const c = (await http().post('/comandas').set(como('garcom')).send({ nomeCliente: 'Ana' }).expect(201)).body as ComandaDetalhe;
    for (const item of itens) await http().post(`/comandas/${c.id}/itens`).set(como('garcom')).send(item).expect(201);
    return (await http().post(`/comandas/${c.id}/enviar`).set(como('garcom')).expect(200)).body as ComandaDetalhe;
  };
  const fila = async (setor = 'todos', quem = 'cozinha') =>
    (await http().get(`/cozinha/fila?setor=${setor}`).set(como(quem)).expect(200)).body as PedidoFila[];
  const status = (itemIds: string[], novo: string, quem = 'cozinha') =>
    http().post('/cozinha/status').set(como(quem)).send({ itemIds, status: novo });
  const conectar = (quem: string) =>
    new Promise<Socket>((ok, erro) => {
      const s = io(url, { path: '/ws', auth: { token: tokens[quem] }, transports: ['websocket'] });
      sockets.push(s);
      s.on('connect', () => setTimeout(() => ok(s), 100)); // dá tempo de entrar na sala
      s.on('connect_error', erro);
    });
  const esperarEvento = (s: Socket, ms = 2000) =>
    new Promise<boolean>((ok) => {
      const t = setTimeout(() => ok(false), ms);
      s.once(EVENTO_FILA_MUDOU, () => {
        clearTimeout(t);
        ok(true);
      });
    });

  it('pedido enviado aparece na fila agrupado, separado por setor e sem itens sem preparo', async () => {
    const c = await pedir([
      { produtoId: burguer, quantidade: 2, observacao: 'sem cebola' },
      { produtoId: chope, quantidade: 1 },
      { produtoId: agua, quantidade: 1 },
    ]);
    const todos = (await fila()).filter((p) => p.comandaId === c.id);
    expect(todos).toHaveLength(1);
    expect(todos[0]!.itens.map((i) => i.nomeProduto).sort()).toEqual(['Chope', 'X-Burguer']);
    expect(todos[0]!.itens.find((i) => i.nomeProduto === 'X-Burguer')!.observacao).toBe('sem cebola');
    const cozinha = (await fila('cozinha')).filter((p) => p.comandaId === c.id);
    expect(cozinha[0]!.itens.map((i) => i.nomeProduto)).toEqual(['X-Burguer']);
    const bar = (await fila('bar')).filter((p) => p.comandaId === c.id);
    expect(bar[0]!.itens.map((i) => i.nomeProduto)).toEqual(['Chope']);
  });

  it('item segue novo → em preparo → pronto → entregue, sem pular etapa', async () => {
    const c = await pedir([{ produtoId: burguer, quantidade: 1 }]);
    const id = c.itens[0]!.id;
    expect((await status([id], 'pronto')).status).toBe(400); // pulou o preparo
    await status([id], 'em_preparo').expect(200);
    expect((await status([id], 'em_preparo')).status).toBe(400); // outra tela já mudou
    await status([id], 'pronto').expect(200);
    const naFila = (await fila()).flatMap((p) => p.itens).find((i) => i.id === id);
    expect(naFila?.status).toBe('pronto');
    await status([id], 'entregue', 'garcom').expect(200);
    expect((await fila()).flatMap((p) => p.itens).some((i) => i.id === id)).toBe(false);
    const item = await prisma.itemComanda.findUniqueOrThrow({ where: { id } });
    expect(item.preparoEm && item.prontoEm && item.entregueEm).toBeTruthy();
  });

  it('garçom e caixa só marcam entregue; garçom não vê a fila', async () => {
    const c = await pedir([{ produtoId: burguer, quantidade: 1 }]);
    const id = c.itens[0]!.id;
    expect((await status([id], 'em_preparo', 'garcom')).status).toBe(403);
    expect((await status([id], 'em_preparo', 'caixa')).status).toBe(403);
    await http().get('/cozinha/fila').set(como('garcom')).expect(403);
  });

  it('cozinha de outro restaurante não vê nem mexe nos pedidos', async () => {
    const c = await pedir([{ produtoId: burguer, quantidade: 1 }]);
    expect((await fila('todos', 'cozinha_b')).some((p) => p.comandaId === c.id)).toBe(false);
    expect((await status([c.itens[0]!.id], 'em_preparo', 'cozinha_b')).status).toBe(400);
  });

  it('tela da cozinha recebe aviso em tempo real; outro restaurante não recebe', async () => {
    const minha = await conectar('cozinha');
    const outra = await conectar('cozinha_b');
    const avisoMeu = esperarEvento(minha);
    const avisoOutro = esperarEvento(outra, 800);
    const c = await pedir([{ produtoId: burguer, quantidade: 1 }]);
    expect(await avisoMeu).toBe(true);
    expect(await avisoOutro).toBe(false);

    const deNovo = esperarEvento(minha);
    await status([c.itens[0]!.id], 'em_preparo').expect(200);
    expect(await deNovo).toBe(true);
  });

  it('conexão sem token válido é recusada', async () => {
    const s = io(url, { path: '/ws', auth: { token: 'invalido' }, transports: ['websocket'], reconnection: false });
    sockets.push(s);
    const desconectou = await new Promise<boolean>((ok) => {
      const t = setTimeout(() => ok(false), 2000);
      s.on('disconnect', () => {
        clearTimeout(t);
        ok(true);
      });
    });
    expect(desconectou).toBe(true);
  });
});
