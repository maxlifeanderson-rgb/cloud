import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** Valida o corpo da requisição com um schema Zod de @erp/shared. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(valor: unknown): T {
    const resultado = this.schema.safeParse(valor);
    if (!resultado.success) {
      throw new BadRequestException({
        message: resultado.error.issues[0]?.message ?? 'Dados inválidos',
        erros: resultado.error.flatten().fieldErrors,
      });
    }
    return resultado.data;
  }
}
