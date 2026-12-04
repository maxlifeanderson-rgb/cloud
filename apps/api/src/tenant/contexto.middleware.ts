import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { contextoRequisicao } from './contexto';

/** Abre um contexto vazio para cada requisição. O login preenche restaurante e usuário. */
@Injectable()
export class ContextoMiddleware implements NestMiddleware {
  use(_req: Request, _res: Response, next: NextFunction) {
    contextoRequisicao.run({}, () => next());
  }
}
