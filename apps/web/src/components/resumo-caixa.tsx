import { formatarData, formatarReais, FORMAS_PAGAMENTO, NOMES_FORMAS_PAGAMENTO, type ResumoCaixa } from '@erp/shared';
import { formatarHora } from './dinheiro';

function Linha({ rotulo, valor, forte = false }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${forte ? 'font-bold' : ''}`}>
      <dt>{rotulo}</dt>
      <dd>{valor}</dd>
    </div>
  );
}

/** Resumo do caixa: vendas por forma e conferência do dinheiro na gaveta. */
export function ResumoCaixaCartao({ caixa }: { caixa: ResumoCaixa }) {
  const abertura = `${formatarData(new Date(caixa.abertoEm))} ${formatarHora(caixa.abertoEm)}`;
  return (
    <section aria-label="Resumo do caixa" className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <p className="text-sm text-slate-600">
        Aberto por {caixa.abertoPor} em {abertura}
        {caixa.fechadoEm && ` · fechado por ${caixa.fechadoPor} às ${formatarHora(caixa.fechadoEm)}`}
      </p>
      <div>
        <h3 className="mb-1 font-semibold">Vendas ({caixa.vendas})</h3>
        <dl className="flex flex-col gap-1 text-sm">
          {FORMAS_PAGAMENTO.map((f) => (
            <Linha key={f} rotulo={NOMES_FORMAS_PAGAMENTO[f]} valor={formatarReais(caixa.porForma[f])} />
          ))}
          <Linha rotulo="Total vendido" valor={formatarReais(caixa.totalVendasCentavos)} forte />
          <Linha rotulo="Taxa de serviço incluída" valor={formatarReais(caixa.taxaServicoCentavos)} />
          <Linha rotulo="Descontos dados" valor={formatarReais(caixa.descontosCentavos)} />
        </dl>
      </div>
      <div>
        <h3 className="mb-1 font-semibold">Dinheiro na gaveta</h3>
        <dl className="flex flex-col gap-1 text-sm">
          <Linha rotulo="Troco inicial" valor={formatarReais(caixa.valorInicialCentavos)} />
          <Linha rotulo="Vendas em dinheiro" valor={formatarReais(caixa.porForma.dinheiro)} />
          <Linha rotulo="Suprimentos" valor={`+ ${formatarReais(caixa.suprimentosCentavos)}`} />
          <Linha rotulo="Sangrias" valor={`− ${formatarReais(caixa.sangriasCentavos)}`} />
          <Linha rotulo="Deveria ter" valor={formatarReais(caixa.dinheiroEsperadoCentavos)} forte />
          {caixa.valorContadoCentavos !== null && (
            <>
              <Linha rotulo="Contado" valor={formatarReais(caixa.valorContadoCentavos)} forte />
              <div
                className={`flex justify-between font-bold ${
                  caixa.diferencaCentavos === 0 ? 'text-green-700' : 'text-red-700'
                }`}
              >
                <dt>{caixa.diferencaCentavos! < 0 ? 'Faltou' : caixa.diferencaCentavos! > 0 ? 'Sobrou' : 'Diferença'}</dt>
                <dd>{formatarReais(Math.abs(caixa.diferencaCentavos!))}</dd>
              </div>
            </>
          )}
        </dl>
      </div>
      {caixa.movimentos.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Sangrias e suprimentos</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {caixa.movimentos.map((m) => (
              <li key={m.id} className="flex justify-between gap-3">
                <span>
                  {formatarHora(m.criadoEm)} · {m.tipo === 'sangria' ? 'Sangria' : 'Suprimento'} · {m.motivo} ({m.usuario})
                </span>
                <span>{formatarReais(m.valorCentavos)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {caixa.observacaoFechamento && <p className="text-sm italic">Obs.: {caixa.observacaoFechamento}</p>}
    </section>
  );
}
