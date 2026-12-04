import { Body, Controller, Get, Put } from '@nestjs/common';
import { restauranteEdicaoSchema, type RestauranteEdicao } from '@erp/shared';
import { Perfis } from '../auth/decorators';
import { ZodPipe } from '../comum/zod.pipe';
import { RestauranteService } from './restaurante.service';

@Controller('restaurante')
export class RestauranteController {
  constructor(private readonly restaurantes: RestauranteService) {}

  @Perfis('dono', 'gerente')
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
