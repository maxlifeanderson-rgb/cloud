import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { contextoAtual } from './contexto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class SemRestauranteError extends Error {
  constructor() {
    super('Nenhum restaurante definido para esta operação');
  }
}

/**
 * Executa operações no banco "dentro" de um restaurante.
 *
 * Abre uma transação, troca para o papel erp_app (que obedece a RLS) e informa o
 * restaurante. O banco então só mostra e só aceita linhas desse restaurante.
 */
@Injectable()
export class TenantService {
  constructor(private readonly prisma: PrismaService) {}

  async executar<T>(
    operacao: (tx: Prisma.TransactionClient) => Promise<T>,
    restauranteId: string | undefined = contextoAtual()?.restauranteId,
  ): Promise<T> {
    if (!restauranteId || !UUID.test(restauranteId)) {
      throw new SemRestauranteError();
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE erp_app');
      await tx.$executeRaw`SELECT set_config('app.restaurante_id', ${restauranteId}, true)`;
      return operacao(tx);
    });
  }
}
