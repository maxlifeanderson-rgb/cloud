import type { FormaPagamento } from './pdv';

/** Painel do dono/gerente: números de hoje, da operação agora e da semana. */
export interface Dashboard {
  /** Dia de hoje no fuso do restaurante (aaaa-mm-dd). */
  hoje: string;
  vendasHoje: ResumoDia;
  /** Mesmo dia da semana passada, até o mesmo horário (comparação justa). */
  vendasSemanaPassada: ResumoDia;
  /** Faturamento por hora (0–23) hoje e no mesmo dia da semana passada (dia inteiro). */
  porHora: { hora: number; hojeCentavos: number; semanaPassadaCentavos: number }[];
  /** Últimos 7 dias, incluindo hoje. */
  ultimos7Dias: { dia: string; totalCentavos: number; vendas: number }[];
  topProdutosHoje: { produto: string; quantidade: number; totalCentavos: number }[];
  formasHoje: { forma: FormaPagamento; totalCentavos: number }[];
  agora: {
    comandasAbertas: number;
    valorEmAbertoCentavos: number;
    mesasOcupadas: number;
    mesasTotal: number;
    contasPedidas: number;
    itensNaCozinha: number;
    /** Itens novos ou em preparo há 15 minutos ou mais. */
    itensAtrasados: number;
    /** Média de minutos entre enviar e ficar pronto, hoje. null se não houve. */
    preparoMedioMin: number | null;
  };
  caixa: { aberto: boolean; dinheiroNaGavetaCentavos: number | null; abertoPor: string | null };
  estoqueBaixo: { total: number; insumos: { id: string; nome: string }[] };
}

export interface ResumoDia {
  totalCentavos: number;
  vendas: number;
  ticketMedioCentavos: number;
}

/** Variação percentual arredondada; null quando não há base de comparação. */
export function variacaoPercentual(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}
