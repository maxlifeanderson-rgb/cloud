import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Conexão com o banco.
 *
 * ATENÇÃO: usar este serviço direto IGNORA o isolamento entre restaurantes (RLS),
 * porque conecta com o usuário dono do banco. Use só em pontos administrativos
 * bem controlados (login, criação de restaurante, tarefas internas).
 * Para dados de um restaurante, use sempre TenantService.executar().
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
