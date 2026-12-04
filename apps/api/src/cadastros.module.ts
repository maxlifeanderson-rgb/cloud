import { Module } from '@nestjs/common';
import { RestauranteController } from './restaurante/restaurante.controller';
import { RestauranteService } from './restaurante/restaurante.service';
import { UsuariosController } from './usuarios/usuarios.controller';
import { UsuariosService } from './usuarios/usuarios.service';

@Module({
  controllers: [RestauranteController, UsuariosController],
  providers: [RestauranteService, UsuariosService],
})
export class CadastrosModule {}
