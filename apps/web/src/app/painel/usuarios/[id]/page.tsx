'use client';

import type { UsuarioResumo } from '@erp/shared';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Aviso, Cabecalho } from '@/components/ui';
import { FormularioUsuario } from '@/components/formulario-usuario';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function EditarUsuario() {
  const { id } = useParams<{ id: string }>();
  const { usuario, erro: erroSessao } = useUsuarioLogado('usuarios');
  const [existente, setExistente] = useState<UsuarioResumo | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!usuario) return;
    chamarApi<UsuarioResumo>(`/usuarios/${id}`)
      .then(setExistente)
      .catch((e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível carregar'));
  }, [usuario, id]);

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-6">
      <Cabecalho titulo="Editar usuário" voltarPara="/painel/usuarios" />
      {(erroSessao || erro) && <Aviso tipo="erro">{erroSessao ?? erro}</Aviso>}
      {usuario && existente ? (
        <FormularioUsuario logado={usuario} existente={existente} />
      ) : (
        !erro && <p className="text-slate-500">Carregando…</p>
      )}
    </main>
  );
}
