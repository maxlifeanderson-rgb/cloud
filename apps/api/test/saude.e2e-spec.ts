import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { respostaSaudeSchema } from '@erp/shared';
import { AppModule } from '../src/app.module';

describe('GET /saude', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde que a API está no ar', async () => {
    const resposta = await request(app.getHttpServer()).get('/saude').expect(200);
    expect(respostaSaudeSchema.parse(resposta.body).status).toBe('ok');
  });
});
