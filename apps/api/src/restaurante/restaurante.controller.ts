import { Body, Controller, Get, Put } from '@nestjs/common';
import { restauranteEdicaoSchema, type RestauranteEdicao } from '@erp/shared';
import { Perfis, Areas } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { RestauranteService } from './restaurante.service';

@Controller('restaurante')
export class RestauranteController {
  constructor(private readonly restaurantes: RestauranteService) {}

  @Areas('restaurante')
  @Get()
  ver() {
    return this.restaurantes.ver();
  }

  @Perfis('dono')
  @Put()
  editar(@Body(new ZodPipe(restauranteEdicaoSchema)) dados: RestauranteEdicao) {
    return this.restaurantes.editar(dados);
  }
}
