'use client';

import type { ResumoCaixa } from '@erp/shared';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ResumoCaixaCartao } from '@/components/resumo-caixa';
import { Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function PaginaFechamentoCaixa() {
  const { id } = useParams<{ id: string }>();
  const { usuario, erro: erroSessao } = useUsuarioLogado('relatorios');
  const [caixa, setCaixa] = useState<ResumoCaixa | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!usuario) return;
    chamarApi<ResumoCaixa>(`/caixa/${id}`)
      .then(setCaixa)
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar'));
  }, [usuario, id]);

  if (erroSessao || erro) return <p className="p-6 text-red-800">{erroSessao ?? erro}</p>;
  if (!caixa) return <p className="p-6 text-slate-500">Carregando…</p>;
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-5">
      <Cabecalho titulo="Fechamento de caixa" voltarPara="/painel/relatorios" />
      <ResumoCaixaCartao caixa={caixa} />
    </main>
  );
}
