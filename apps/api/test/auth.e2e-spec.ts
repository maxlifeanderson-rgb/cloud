import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { respostaLoginSchema } from '@erp/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Perfis } from '../src/auth/decorators';
import { PrismaService } from '../src/prisma/prisma.service';

// Rotas só para o teste: uma restrita ao dono e uma que esqueceu de declarar perfis.
@Controller('teste-perfis')
class RotasDeTeste {
  @Perfis('dono')
  @Get('so-dono')
  soDono() {
    return { ok: true };
  }

  @Get('sem-perfil-declarado')
  semPerfil() {
    return { ok: true };
  }
}

describe('Login e perfis', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restauranteId: string;
  const sufixo = Date.now();
  const emailDono = `dono-${sufixo}@teste.local`;
  const emailGarcom = `garcom-${sufixo}@teste.local`;
  const emailInativo = `inativo-${sufixo}@teste.local`;
  const http = () => request(app.getHttpServer());

  function entrar(email: string, senha = 'segredo123') {
    return http().post('/auth/login').send({ email, senha });
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule], controllers: [RotasDeTeste] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const senhaHash = await hash('segredo123', 4);
    const restaurante = await prisma.restaurante.create({
      data: { nome: 'Restaurante Teste Login', cnpj: String(sufixo).padStart(14, '9').slice(-14) },
    });
    restauranteId = restaurante.id;
    await prisma.usuario.createMany({
      data: [
        { restauranteId, nome: 'Dono', email: emailDono, senhaHash, perfil: 'dono' },
        { restauranteId, nome: 'Garçom', email: emailGarcom, senhaHash, perfil: 'garcom' },
        { restauranteId, nome: 'Inativo', email: emailInativo, senhaHash, perfil: 'caixa', ativo: false },
      ],
    });
  });

  afterAll(async () => {
    await prisma.sessao.deleteMany({ where: { restauranteId } });
    await prisma.usuario.deleteMany({ where: { restauranteId } });
    await prisma.restaurante.delete({ where: { id: restauranteId } });
    await app.close();
  });

  it('entra com e-mail e senha corretos (e-mail sem diferenciar maiúsculas)', async () => {
    const resposta = await entrar(emailDono.toUpperCase()).expect(200);
    const corpo = respostaLoginSchema.parse(resposta.body);
    expect(corpo.usuario.perfil).toBe('dono');
    expect(corpo.usuario.restaurante.id).toBe(restauranteId);

    const sessao = await prisma.sessao.findFirstOrThrow({ where: { usuario: { email: emailDono } } });
    expect(sessao.tokenHash).not.toBe(corpo.token); // o banco guarda só o hash
  });

  it('recusa senha errada, e-mail desconhecido e usuário inativo com a mesma mensagem', async () => {
    const respostas = await Promise.all([
      entrar(emailDono, 'errada'),
      entrar(`ninguem-${sufixo}@teste.local`),
      entrar(emailInativo),
    ]);
    for (const r of respostas) {
      expect(r.status).toBe(401);
      expect(r.body.message).toBe('E-mail ou senha incorretos');
    }
  });

  it('recusa dados mal formatados', async () => {
    await http().post('/auth/login').send({ email: 'nao-e-email', senha: '' }).expect(400);
  });

  it('sem token, rotas protegidas respondem 401', async () => {
    await http().get('/auth/eu').expect(401);
    await http().get('/auth/eu').set('Authorization', 'Bearer token-inventado').expect(401);
  });

  it('com token, mostra o usuário logado', async () => {
    const { token } = (await entrar(emailGarcom)).body;
    const eu = await http().get('/auth/eu').set('Authorization', `Bearer ${token}`).expect(200);
    expect(eu.body.email).toBe(emailGarcom);
    expect(eu.body.perfil).toBe('garcom');
  });

  it('cada rota confere o perfil', async () => {
    const tokenDono = (await entrar(emailDono)).body.token;
    const tokenGarcom = (await entrar(emailGarcom)).body.token;
    await http().get('/teste-perfis/so-dono').set('Authorization', `Bearer ${tokenDono}`).expect(200);
    await http().get('/teste-perfis/so-dono').set('Authorization', `Bearer ${tokenGarcom}`).expect(403);
  });

  it('rota que esqueceu de declarar perfis fica bloqueada para todos', async () => {
    const tokenDono = (await entrar(emailDono)).body.token;
    await http().get('/teste-perfis/sem-perfil-declarado').set('Authorization', `Bearer ${tokenDono}`).expect(403);
  });

  it('depois de sair, o token deixa de valer', async () => {
    const { token } = (await entrar(emailDono)).body;
    await http().post('/auth/sair').set('Authorization', `Bearer ${token}`).expect(204);
    await http().get('/auth/eu').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('usuário desativado perde o acesso na hora, mesmo com sessão aberta', async () => {
    const { token } = (await entrar(emailGarcom)).body;
    await prisma.usuario.update({ where: { email: emailGarcom }, data: { ativo: false } });
    await http().get('/auth/eu').set('Authorization', `Bearer ${token}`).expect(401);
    await prisma.usuario.update({ where: { email: emailGarcom }, data: { ativo: true } });
  });
});
