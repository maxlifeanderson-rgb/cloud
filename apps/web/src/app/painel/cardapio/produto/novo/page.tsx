'use client';

import type { CategoriaCardapio } from '@erp/shared';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FormularioProduto } from '@/components/formulario-produto';
import { Cabecalho } from '@/components/ui';
import { chamarApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

function Conteudo() {
  const categoriaInicial = useSearchParams().get('categoria') ?? undefined;
  const { usuario } = useUsuarioLogado('cardapio');
  const [categorias, setCategorias] = useState<CategoriaCardapio[] | null>(null);

  useEffect(() => {
    if (usuario) void chamarApi<CategoriaCardapio[]>('/cardapio').then(setCategorias);
  }, [usuario]);

  if (!categorias) return <p className="text-slate-500">Carregando…</p>;
  if (categorias.length === 0) return <p>Crie uma categoria antes de cadastrar produtos.</p>;
  return <FormularioProduto categorias={categorias} categoriaInicial={categoriaInicial} />;
}

export default function NovoProduto() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 lg:px-8">
      <Cabecalho titulo="Novo produto" voltarPara="/painel/cardapio" />
      <Suspense>
        <Conteudo />
      </Suspense>
    </main>
  );
}
