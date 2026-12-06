'use client';

import { AREAS, NOMES_PERFIS, podeAcessar, type UsuarioLogado } from '@erp/shared';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { PAGINAS } from '@/components/casca';
import { PainelGestor } from '@/components/dashboard';
import { useUsuarioLogado } from '@/lib/usar-sessao';

const DESCRICOES: Record<string, string> = {
  comandas: 'Abrir mesas e lançar pedidos',
  cozinha: 'Pedidos para preparar',
  caixa: 'Cobrar contas e fechar o caixa',
  cardapio: 'Produtos, preços e adicionais',
  estoque: 'Insumos e ficha técnica',
  relatorios: 'Vendas, caixas e estoque',
  usuarios: 'Equipe e permissões',
  restaurante: 'Nome, CNPJ e endereço',
};

/** Atalhos para as áreas. No computador, o menu lateral já faz isso para o dono e o gerente. */
function Areas({ usuario, soCelular }: { usuario: UsuarioLogado; soCelular: boolean }) {
  const paginas = PAGINAS.filter((p) => podeAcessar(usuario.perfil, p.area));
  return (
    <section aria-label="Áreas disponíveis" className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-3 ${soCelular ? 'lg:hidden' : ''}`}>
      {paginas.map(({ area, href, icone: Icone }) => (
        <Link
          key={area}
          href={href}
          aria-label={AREAS[area].nome}
          className="group flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-marca-50 text-marca-600 transition group-hover:bg-marca-600 group-hover:text-white">
            <Icone className="size-6" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{AREAS[area].nome}</span>
            <span className="block truncate text-sm text-slate-500">{DESCRICOES[area]}</span>
          </span>
          <ChevronRight className="size-5 text-slate-300 transition group-hover:text-marca-600" aria-hidden />
        </Link>
      ))}
    </section>
  );
}

export default function Painel() {
  const { usuario, erro } = useUsuarioLogado();

  if (erro) return <p className="p-6 text-red-800">{erro}</p>;
  if (!usuario) return <p className="p-6 text-slate-500">Carregando…</p>;

  const gestor = podeAcessar(usuario.perfil, 'relatorios');
  if (gestor) {
    return (
      <>
        <PainelGestor usuario={usuario} />
        <div className="mx-auto max-w-7xl px-4 pb-8 lg:hidden">
          <h2 className="mb-3 font-semibold">Atalhos</h2>
          <Areas usuario={usuario} soCelular />
        </div>
      </>
    );
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <header>
        <p className="text-sm font-medium text-marca-700">{NOMES_PERFIS[usuario.perfil]}</p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Olá, {usuario.nome}</h1>
        <p className="text-sm text-slate-500">Escolha por onde começar.</p>
      </header>
      <Areas usuario={usuario} soCelular={false} />
    </main>
  );
}
