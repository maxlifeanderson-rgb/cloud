import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CadastrosModule } from './cadastros.module';
import { CardapioModule } from './cardapio/cardapio.module';
import { ComandasModule } from './comandas/comandas.module';
import { CaixaModule } from './caixa/caixa.module';
import { EstoqueModule } from './estoque/estoque.module';
import { RelatoriosModule } from './relatorios/relatorios.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { CozinhaModule } from './cozinha/cozinha.module';
import { PrismaModule } from './prisma/prisma.module';
import { SaudeController } from './saude/saude.controller';
import { ContextoMiddleware } from './tenant/contexto.middleware';

@Module({
  imports: [PrismaModule, AuthModule, CadastrosModule, CardapioModule, ComandasModule, CozinhaModule, CaixaModule, EstoqueModule, RelatoriosModule, DashboardModule],
  controllers: [SaudeController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ContextoMiddleware).forRoutes('*path');
  }
}
