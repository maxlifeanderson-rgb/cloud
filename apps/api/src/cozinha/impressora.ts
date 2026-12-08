import { Injectable, Logger } from '@nestjs/common';

export interface PedidoParaImprimir {
  restauranteId: string;
  setor: 'cozinha' | 'bar';
  comandaNumero: number;
  mesaNumero: number | null;
  senha: number | null;
  garcom: string;
  itens: { quantidade: number; nome: string; adicionais: string[]; observacao: string | null }[];
}

/**
 * Ponto de encaixe para impressão por setor (cozinha, bar).
 * Para ligar uma impressora de verdade, crie outra classe com este formato
 * (ex.: rede ESC/POS ou um agente local) e troque o provider IMPRESSORA no módulo.
 */
export interface Impressora {
  imprimirPedido(pedido: PedidoParaImprimir): Promise<void>;
}

export const IMPRESSORA = Symbol('IMPRESSORA');

/** Padrão: não imprime, só registra no log. */
@Injectable()
export class ImpressoraNoLog implements Impressora {
  private readonly log = new Logger('Impressora');

  async imprimirPedido(pedido: PedidoParaImprimir): Promise<void> {
    this.log.debug(
      `[${pedido.setor}] Comanda ${pedido.comandaNumero}${pedido.senha ? ` (senha ${pedido.senha})` : ''}: ${pedido.itens.map((i) => `${i.quantidade}x ${i.nome}`).join(', ')}`,
    );
  }
}
