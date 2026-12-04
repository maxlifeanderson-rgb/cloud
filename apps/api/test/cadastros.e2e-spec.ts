import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/** Gera um CNPJ com dígitos verificadores corretos. */
function cnpjValidoAleatorio(): string {
  const base = String(Math.floor(Math.random() * 1e8)).padStart(8, '0') + '0001';
  const dv = (b: string) => {
    const pesos = b.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const resto = b.split('').reduce((t, n, i) => t + Number(n) * pesos[i]!, 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = dv(base);
  return `${base}${d1}${dv(base + d1)}`;
}

describe('Cadastros de restaurante e usuários', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-${sufixo}@teste.local`;
  const ids: string[] = [];
  let usuarioDeB: string;
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });

  async function entrar(quem: string, senha = 'segredo123') {
    const r = await http().post('/auth/login').send({ email: email(quem), senha });
    tokens[quem] = r.body.token;
    return r;
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const senhaHash = await hash('segredo123', 4);
    // CNPJs de teste aleatórios (não precisam ser válidos: são criados direto no banco).
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Restaurante A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Restaurante B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    await prisma.usuario.createMany({
      data: [
        { restauranteId: a.id, nome: 'Dona A', email: email('dono'), senhaHash, perfil: 'dono' },
        { restauranteId: a.id, nome: 'Gerente A', email: email('gerente'), senhaHash, perfil: 'gerente' },
        { restauranteId: a.id, nome: 'Garçom A', email: email('garcom'), senhaHash, perfil: 'garcom' },
      ],
    });
    usuarioDeB = (
      await prisma.usuario.create({
        data: { restauranteId: b.id, nome: 'Dono B', email: email('dono-b'), senhaHash, perfil: 'dono' },
      })
    ).id;
    await entrar('dono');
    await entrar('gerente');
    await entrar('garcom');
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.auditoria.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  describe('restaurante', () => {
    it('dono altera os dados e a mudança fica na auditoria', async () => {
      const resposta = await http()
        .put('/restaurante')
        .set(como('dono'))
        .send({ nome: 'Restaurante A Ltda', nomeFantasia: 'Casa A', cnpj: cnpjValidoAleatorio(), cep: '01310-100', uf: 'SP' });
      expect(resposta.status).toBe(200);
      expect(resposta.body.nomeFantasia).toBe('Casa A');
      expect(resposta.body.cep).toBe('01310100');

      const auditoria = await prisma.auditoria.findFirstOrThrow({
        where: { restauranteId: ids[0], entidade: 'restaurante' },
        include: { usuario: true },
        orderBy: { criadoEm: 'desc' },
      });
      expect(auditoria.usuario?.email).toBe(email('dono'));
      expect((auditoria.antes as { nome: string }).nome).toBe('Restaurante A');
      expect((auditoria.depois as { nome: string }).nome).toBe('Restaurante A Ltda');
    });

    it('recusa CNPJ inválido', async () => {
      const r = await http().put('/restaurante').set(como('dono')).send({ nome: 'Restaurante A', cnpj: '11.222.333/0001-00' });
      expect(r.status).toBe(400);
      expect(r.body.message).toBe('CNPJ inválido');
    });

    it('gerente vê mas não altera; garçom nem vê', async () => {
      await http().get('/restaurante').set(como('gerente')).expect(200);
      await http().put('/restaurante').set(como('gerente')).send({ nome: 'X', cnpj: '11222333000181' }).expect(403);
      await http().get('/restaurante').set(como('garcom')).expect(403);
    });
  });

  describe('usuários', () => {
    it('lista só os usuários do próprio restaurante', async () => {
      const r = await http().get('/usuarios').set(como('gerente')).expect(200);
      const emails = r.body.map((u: { email: string }) => u.email);
      expect(emails).toContain(email('garcom'));
      expect(emails).not.toContain(email('dono-b'));
    });

    it('garçom não acessa a lista de usuários', async () => {
      await http().get('/usuarios').set(como('garcom')).expect(403);
    });

    it('dono cadastra um caixa, que consegue entrar; a senha não vai para a auditoria', async () => {
      const r = await http()
        .post('/usuarios')
        .set(como('dono'))
        .send({ nome: 'Caixa Novo', email: email('caixa').toUpperCase(), perfil: 'caixa', senha: 'senhaforte1' });
      expect(r.status).toBe(201);
      expect(r.body.email).toBe(email('caixa'));
      expect(r.body).not.toHaveProperty('senhaHash');
      expect((await entrar('caixa', 'senhaforte1')).status).toBe(200);

      const auditoria = await prisma.auditoria.findFirstOrThrow({ where: { entidadeId: r.body.id, acao: 'criar' } });
      expect((auditoria.depois as { senhaHash: string }).senhaHash).toBe('***');
    });

    it('não deixa repetir e-mail, nem de outro restaurante', async () => {
      const r = await http()
        .post('/usuarios')
        .set(como('dono'))
        .send({ nome: 'Copia', email: email('dono-b'), perfil: 'garcom', senha: 'senhaforte1' });
      expect(r.status).toBe(409);
    });

    it('recusa senha curta', async () => {
      await http()
        .post('/usuarios')
        .set(como('dono'))
        .send({ nome: 'Curta', email: email('curta'), perfil: 'garcom', senha: '123' })
        .expect(400);
    });

    it('gerente não cria nem altera dono', async () => {
      await http()
        .post('/usuarios')
        .set(como('gerente'))
        .send({ nome: 'Outro dono', email: email('dono2'), perfil: 'dono', senha: 'senhaforte1' })
        .expect(403);
      const dono = await prisma.usuario.findUniqueOrThrow({ where: { email: email('dono') } });
      await http().patch(`/usuarios/${dono.id}`).set(como('gerente')).send({ nome: 'Hackeado' }).expect(403);
    });

    it('não encontra usuário de outro restaurante', async () => {
      await http().get(`/usuarios/${usuarioDeB}`).set(como('dono')).expect(404);
      await http().patch(`/usuarios/${usuarioDeB}`).set(como('dono')).send({ ativo: false }).expect(404);
      const b = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioDeB } });
      expect(b.ativo).toBe(true);
    });

    it('ninguém desativa a própria conta', async () => {
      const dono = await prisma.usuario.findUniqueOrThrow({ where: { email: email('dono') } });
      await http().patch(`/usuarios/${dono.id}`).set(como('dono')).send({ ativo: false }).expect(400);
    });

    it('desativar um usuário derruba a sessão dele na hora', async () => {
      const garcom = await prisma.usuario.findUniqueOrThrow({ where: { email: email('garcom') } });
      await http().get('/auth/eu').set(como('garcom')).expect(200);
      await http().patch(`/usuarios/${garcom.id}`).set(como('gerente')).send({ ativo: false }).expect(200);
      await http().get('/auth/eu').set(como('garcom')).expect(401);
      expect((await entrar('garcom')).status).toBe(401);
    });
  });
});
