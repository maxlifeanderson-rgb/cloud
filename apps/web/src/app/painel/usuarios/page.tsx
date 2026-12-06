'use client';

import { formatarData, NOMES_PERFIS, type UsuarioResumo } from '@erp/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

export default function PaginaUsuarios() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('usuarios');
  const [usuarios, setUsuarios] = useState<UsuarioResumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!usuario) return;
    chamarApi<UsuarioResumo[]>('/usuarios')
      .then(setUsuarios)
      .catch(() => setErro('Não foi possível carregar os usuários'));
  }, [usuario]);

  if (erroSessao || erro) return <p className="p-6 text-red-800">{erroSessao ?? erro}</p>;
  if (!usuarios) return <p className="p-6 text-slate-500">Carregando…</p>;

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <Cabecalho titulo="Usuários" />
        <Link href="/painel/usuarios/novo" className="rounded-lg bg-marca-600 px-4 py-2 font-semibold text-white">
          Novo usuário
        </Link>
      </div>
      {usuarios.length === 0 && <Aviso tipo="erro">Nenhum usuário cadastrado.</Aviso>}
      <ul className="flex flex-col gap-2">
        {usuarios.map((u) => (
          <li key={u.id}>
            <Link
              href={`/painel/usuarios/${u.id}`}
              className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 ${u.ativo ? '' : 'opacity-60'}`}
            >
              <div>
                <p className="font-semibold">{u.nome}</p>
                <p className="text-sm text-slate-500">{u.email}</p>
              </div>
              <div className="text-right text-sm">
                <p className="font-medium">{NOMES_PERFIS[u.perfil]}</p>
                <p className="text-slate-500">
                  {!u.ativo
                    ? 'Desativado'
                    : u.ultimoLoginEm
                      ? `Último acesso ${formatarData(new Date(u.ultimoLoginEm))}`
                      : 'Nunca entrou'}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
