'use client';

import type { CategoriaCardapio } from '@erp/shared';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FormularioProduto } from '@/components/formulario-produto';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function EditarProduto() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useUsuarioLogado('cardapio');
  const [categorias, setCategorias] = useState<CategoriaCardapio[] | null>(null);

  useEffect(() => {
    if (usuario) void chamarApi<CategoriaCardapio[]>('/cardapio').then(setCategorias);
  }, [usuario]);

  const produto = categorias?.flatMap((c) => c.produtos).find((p) => p.id === id);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 lg:px-8">
      <Cabecalho titulo="Editar produto" voltarPara="/painel/cardapio" />
      {!categorias && <p className="text-slate-500">Carregando…</p>}
      {categorias && !produto && <Aviso tipo="erro">Produto não encontrado.</Aviso>}
      {categorias && produto && <FormularioProduto categorias={categorias} existente={produto} />}
    </main>
  );
}
