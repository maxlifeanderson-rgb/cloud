import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { areasPadrao } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Perfis de acesso', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sufixo = Date.now();
  const email = (nome: string) => `${nome}-perm-${sufixo}@teste.local`;
  const ids: string[] = [];
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const como = (quem: string) => ({ Authorization: `Bearer ${tokens[quem]}` });

  async function entrar(quem: string) {
    const r = await http().post('/auth/login').send({ email: email(quem), senha: 'segredo123' });
    tokens[quem] = r.body.token;
    return r;
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const senhaHash = await hash('segredo123', 4);
    const cnpj = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
    const a = await prisma.restaurante.create({ data: { nome: 'Perm A', cnpj: cnpj() } });
    const b = await prisma.restaurante.create({ data: { nome: 'Perm B', cnpj: cnpj() } });
    ids.push(a.id, b.id);
    await prisma.usuario.createMany({
      data: [
        { restauranteId: a.id, nome: 'Dono', email: email('dono'), senhaHash, perfil: 'dono' },
        { restauranteId: a.id, nome: 'Gerente', email: email('gerente'), senhaHash, perfil: 'gerente' },
        { restauranteId: a.id, nome: 'Garçom', email: email('garcom'), senhaHash, perfil: 'garcom' },
        { restauranteId: b.id, nome: 'Garçom B', email: email('garcom-b'), senhaHash, perfil: 'garcom' },
      ],
    });
    for (const quem of ['dono', 'gerente', 'garcom', 'garcom-b']) await entrar(quem);
  });

  afterAll(async () => {
    const where = { restauranteId: { in: ids } };
    await prisma.auditoria.deleteMany({ where });
    await prisma.perfilAcesso.deleteMany({ where });
    await prisma.sessao.deleteMany({ where });
    await prisma.usuario.deleteMany({ where });
    await prisma.restaurante.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('vem com os perfis padrão já cadastrados', async () => {
    const r = await http().get('/permissoes').set(como('gerente')).expect(200);
    expect(r.body.garcom).toEqual(areasPadrao('garcom'));
    expect(r.body.gerente).toEqual(areasPadrao('gerente'));
    const login = await entrar('garcom');
    expect(login.body.usuario.areas).toEqual(areasPadrao('garcom'));
  });

  it('garçom não vê nem muda; gerente vê mas não muda', async () => {
    await http().get('/permissoes').set(como('garcom')).expect(403);
    const atual = (await http().get('/permissoes').set(como('gerente'))).body;
    await http().put('/permissoes').set(como('gerente')).send(atual).expect(403);
  });

  it('dono libera o caixa para o garçom, e o garçom passa a abrir o caixa', async () => {
    await http().get('/caixa/atual').set(como('garcom')).expect(403);
    const atual = (await http().get('/permissoes').set(como('dono'))).body;
    const r = await http()
      .put('/permissoes')
      .set(como('dono'))
      .send({ ...atual, garcom: [...atual.garcom, 'caixa'] })
      .expect(200);
    expect(r.body.garcom).toContain('caixa');

    await http().get('/caixa/atual').set(como('garcom')).expect(200);
    const eu = await http().get('/auth/eu').set(como('garcom')).expect(200);
    expect(eu.body.areas).toContain('caixa');

    // Garçom de outro restaurante continua sem caixa.
    await http().get('/caixa/atual').set(como('garcom-b')).expect(403);

    const auditoria = await prisma.auditoria.findFirstOrThrow({ where: { restauranteId: ids[0], entidade: 'perfil_acesso' } });
    expect((auditoria.depois as { garcom: string[] }).garcom).toContain('caixa');
  });

  it('dono tira os relatórios do gerente', async () => {
    const atual = (await http().get('/permissoes').set(como('dono'))).body;
    await http()
      .put('/permissoes')
      .set(como('dono'))
      .send({ ...atual, gerente: atual.gerente.filter((a: string) => a !== 'relatorios') })
      .expect(200);
    await http().get('/dashboard').set(como('gerente')).expect(403);
    await http().get('/dashboard').set(como('dono')).expect(200);
  });

  it('recusa área que não existe', async () => {
    const atual = (await http().get('/permissoes').set(como('dono'))).body;
    await http().put('/permissoes').set(como('dono')).send({ ...atual, caixa: ['foguete'] }).expect(400);
  });
});
