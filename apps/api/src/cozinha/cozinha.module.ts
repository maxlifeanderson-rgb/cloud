import { Global, Module } from '@nestjs/common';
import { CozinhaController } from './cozinha.controller';
import { CozinhaGateway } from './cozinha.gateway';
import { CozinhaService } from './cozinha.service';
import { EventosPedidos } from './eventos.service';
import { IMPRESSORA, ImpressoraNoLog } from './impressora';

@Global()
@Module({
  controllers: [CozinhaController],
  providers: [CozinhaService, EventosPedidos, CozinhaGateway, { provide: IMPRESSORA, useClass: ImpressoraNoLog }],
  exports: [CozinhaService, EventosPedidos],
})
export class CozinhaModule {}
