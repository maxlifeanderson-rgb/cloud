import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { lerEnv } from './env';

async function iniciar() {
  const env = lerEnv();
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: env.WEB_URL, credentials: true });
  await app.listen(env.API_PORT);
  console.log(`API rodando em http://localhost:${env.API_PORT}`);
}

void iniciar();
