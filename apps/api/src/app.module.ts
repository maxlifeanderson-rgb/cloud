import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CadastrosModule } from './cadastros.module';
import { PrismaModule } from './prisma/prisma.module';
import { SaudeController } from './saude/saude.controller';
import { ContextoMiddleware } from './tenant/contexto.middleware';

@Module({
  imports: [PrismaModule, AuthModule, CadastrosModule],
  controllers: [SaudeController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ContextoMiddleware).forRoutes('*path');
  }
}
