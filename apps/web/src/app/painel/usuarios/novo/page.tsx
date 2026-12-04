'use client';

import { Cabecalho } from '@/components/ui';
import { FormularioUsuario } from '@/components/formulario-usuario';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function NovoUsuario() {
  const { usuario, erro } = useUsuarioLogado('usuarios');
  if (erro) return <p className="p-6 text-red-800">{erro}</p>;
  if (!usuario) return <p className="p-6 text-slate-500">Carregando…</p>;
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-6">
      <Cabecalho titulo="Novo usuário" voltarPara="/painel/usuarios" />
      <FormularioUsuario logado={usuario} />
    </main>
  );
}
