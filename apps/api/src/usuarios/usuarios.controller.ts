import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  usuarioCriacaoSchema,
  usuarioEdicaoSchema,
  type UsuarioCriacao,
  type UsuarioEdicao,
} from '@erp/shared';
import { Areas } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Areas('usuarios')
  @Get()
  listar() {
    return this.usuarios.listar();
  }

  @Areas('usuarios')
  @Get(':id')
  ver(@Param('id', ParseUUIDPipe) id: string) {
    return this.usuarios.ver(id);
  }

  @Areas('usuarios')
  @Post()
  criar(@Body(new ZodPipe(usuarioCriacaoSchema)) dados: UsuarioCriacao) {
    return this.usuarios.criar(dados);
  }

  @Areas('usuarios')
  @Patch(':id')
  editar(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(usuarioEdicaoSchema)) dados: UsuarioEdicao) {
    return this.usuarios.editar(id, dados);
  }
}
