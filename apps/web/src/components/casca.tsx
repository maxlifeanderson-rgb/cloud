'use client';

import { AREAS, NOMES_PERFIS, podeAcessar, type Area, type UsuarioLogado } from '@erp/shared';
import {
  ChartColumn,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Store,
  UtensilsCrossed,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { buscarUsuarioAtual, sair } from '@/lib/api';

/** Telas de cada área, com o ícone do menu. A ordem é a do menu. */
export const PAGINAS: { area: Area; href: string; icone: LucideIcon }[] = [
  { area: 'comandas', href: '/comandas', icone: ClipboardList },
  { area: 'cozinha', href: '/cozinha', icone: ChefHat },
  { area: 'caixa', href: '/caixa', icone: Wallet },
  { area: 'cardapio', href: '/painel/cardapio', icone: UtensilsCrossed },
  { area: 'estoque', href: '/painel/estoque', icone: Package },
  { area: 'relatorios', href: '/painel/relatorios', icone: ChartColumn },
  { area: 'usuarios', href: '/painel/usuarios', icone: Users },
  { area: 'restaurante', href: '/painel/restaurante', icone: Store },
];

function Marca() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-marca-400 to-marca-600 text-white shadow-sm">
        <UtensilsCrossed className="size-5" aria-hidden />
      </span>
      <span className="text-[15px] font-bold tracking-tight">ERP Restaurante</span>
    </div>
  );
}

function Navegacao({ usuario, aoNavegar }: { usuario: UsuarioLogado; aoNavegar?: () => void }) {
  const caminho = usePathname();
  const itens = [
    { nome: 'Início', href: '/painel', icone: LayoutDashboard },
    ...PAGINAS.filter((p) => podeAcessar(usuario.perfil, p.area)).map((p) => ({ nome: AREAS[p.area].nome, href: p.href, icone: p.icone })),
  ];
  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-1">
      {itens.map(({ nome, href, icone: Icone }) => {
        const ativo = href === '/painel' ? caminho === '/painel' : caminho.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={aoNavegar}
            aria-current={ativo ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              ativo ? 'bg-marca-50 text-marca-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icone className={`size-5 ${ativo ? 'text-marca-600' : 'text-slate-400'}`} aria-hidden />
            {nome}
          </Link>
        );
      })}
    </nav>
  );
}

function Iniciais({ nome }: { nome: string }) {
  const letras = nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
  return (
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">
      {letras}
    </span>
  );
}

/** Moldura de todas as telas internas: menu lateral (no celular, gaveta) e barra de cima. */
export function Casca({ children }: { children: ReactNode }) {
  const router = useRouter();
  const caminho = usePathname();
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(null);
  const [menuAberto, setMenuAberto] = useState(false);

  useEffect(() => {
    buscarUsuarioAtual()
      .then(setUsuario)
      .catch(() => undefined); // a própria tela trata o login vencido
  }, []);

  useEffect(() => setMenuAberto(false), [caminho]);

  async function aoSair() {
    await sair().catch(() => undefined);
    router.replace('/login');
  }

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col gap-6 border-r border-slate-200 bg-white px-4 py-5 lg:flex">
        <Marca />
        {usuario && <Navegacao usuario={usuario} />}
        {usuario && (
          <div className="mt-auto flex items-center gap-2.5 rounded-xl bg-slate-50 p-3">
            <Store className="size-4 shrink-0 text-slate-400" aria-hidden />
            <p className="truncate text-sm font-medium text-slate-700">{usuario.restaurante.nome}</p>
          </div>
        )}
      </aside>

      {menuAberto && usuario && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuAberto(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col gap-6 bg-white px-4 py-5 shadow-xl">
            <div className="flex items-center justify-between">
              <Marca />
              <button onClick={() => setMenuAberto(false)} aria-label="Fechar menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <Navegacao usuario={usuario} aoNavegar={() => setMenuAberto(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <div className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur lg:px-8">
          <button
            onClick={() => setMenuAberto(true)}
            aria-label="Abrir menu"
            className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <p className="min-w-0 truncate text-sm font-semibold text-slate-700">{usuario?.restaurante.nome}</p>
          <div className="ml-auto flex items-center gap-3">
            {usuario && (
              <div className="hidden items-center gap-2.5 sm:flex">
                <Iniciais nome={usuario.nome} />
                <div className="leading-tight">
                  <p className="text-sm font-medium">{usuario.nome}</p>
                  <p className="text-xs text-slate-500">{NOMES_PERFIS[usuario.perfil]}</p>
                </div>
              </div>
            )}
            <button
              onClick={aoSair}
              className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="size-4" aria-hidden />
              Sair
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
