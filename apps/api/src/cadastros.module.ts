import { Module } from '@nestjs/common';
import { PermissoesController } from './permissoes/permissoes.controller';
import { PermissoesService } from './permissoes/permissoes.service';
import { RestauranteController } from './restaurante/restaurante.controller';
import { RestauranteService } from './restaurante/restaurante.service';
import { UsuariosController } from './usuarios/usuarios.controller';
import { UsuariosService } from './usuarios/usuarios.service';

@Module({
  controllers: [RestauranteController, UsuariosController, PermissoesController],
  providers: [RestauranteService, UsuariosService, PermissoesService],
})
export class CadastrosModule {}
