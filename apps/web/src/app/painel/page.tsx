'use client';

import { AREAS, NOMES_PERFIS, podeAcessar, type Area, type UsuarioLogado } from '@erp/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apagarSessao, buscarUsuarioAtual, ErroApi, sair } from '@/lib/api';

// Áreas que já têm tela. As outras aparecem como "Em breve".
const PAGINAS: Partial<Record<Area, string>> = {
  comandas: '/comandas',
  cozinha: '/cozinha',
  caixa: '/caixa',
  estoque: '/painel/estoque',
  relatorios: '/painel/relatorios',
  cardapio: '/painel/cardapio',
  restaurante: '/painel/restaurante',
  usuarios: '/painel/usuarios',
};

export default function Painel() {
  const router = useRouter();
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    buscarUsuarioAtual()
      .then(setUsuario)
      .catch((e) => {
        if (e instanceof ErroApi && e.status === 401) {
          apagarSessao();
          router.replace('/login');
        } else {
          setErro('Não foi possível carregar seus dados. Tente de novo.');
        }
      });
  }, [router]);

  async function aoSair() {
    await sair().catch(() => undefined);
    router.replace('/login');
  }

  if (erro) return <p className="p-6 text-red-800">{erro}</p>;
  if (!usuario) return <p className="p-6 text-slate-500">Carregando…</p>;

  const areas = (Object.keys(AREAS) as Area[]).filter((area) => podeAcessar(usuario.perfil, area));

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">{usuario.restaurante.nome}</p>
          <h1 className="text-xl font-bold">Olá, {usuario.nome}</h1>
          <p className="text-sm text-slate-600">Perfil: {NOMES_PERFIS[usuario.perfil]}</p>
        </div>
        <button onClick={aoSair} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">
          Sair
        </button>
      </header>
      <section aria-label="Áreas disponíveis" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {areas.map((area) => {
          const destino = PAGINAS[area];
          return destino ? (
            <Link key={area} href={destino} className="rounded-xl bg-white p-4 shadow hover:bg-slate-100">
              <p className="font-semibold">{AREAS[area].nome}</p>
            </Link>
          ) : (
            <div key={area} className="rounded-xl bg-white p-4 shadow">
              <p className="font-semibold">{AREAS[area].nome}</p>
              <p className="text-xs text-slate-500">Em breve</p>
            </div>
          );
        })}
      </section>
    </main>
  );
}
