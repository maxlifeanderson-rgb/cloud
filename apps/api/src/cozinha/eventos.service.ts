import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

/**
 * Avisa quem estiver ouvindo (a tela da cozinha via WebSocket) que a fila de um
 * restaurante mudou. Chame só depois que a transação foi gravada.
 *
 * Observação: funciona com um servidor da API. Com vários servidores, trocar por Redis (pub/sub).
 */
@Injectable()
export class EventosPedidos {
  readonly filaMudou$ = new Subject<string>();

  filaMudou(restauranteId: string) {
    this.filaMudou$.next(restauranteId);
  }
}
