'use client';

import { AREAS, NOMES_PERFIS, type Area, type UsuarioLogado } from '@erp/shared';
import {
  ChartColumn,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelTopClose,
  PanelTopOpen,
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

type ModoMenu = 'nomes' | 'icones';
const CHAVE_MODO = 'erp.menu';

function lerModo(): ModoMenu {
  try {
    return localStorage.getItem(CHAVE_MODO) === 'icones' ? 'icones' : 'nomes';
  } catch {
    return 'nomes';
  }
}

function itensDoMenu(usuario: UsuarioLogado) {
  return [
    { nome: 'Início', href: '/painel', icone: LayoutDashboard },
    ...PAGINAS.filter((p) => usuario.areas.includes(p.area)).map((p) => ({ nome: AREAS[p.area].nome, href: p.href, icone: p.icone })),
  ];
}

function estaAtivo(caminho: string, href: string) {
  return href === '/painel' ? caminho === '/painel' : caminho.startsWith(href);
}

/** Menu da gaveta do celular (lista vertical). */
function NavegacaoGaveta({ usuario, aoNavegar }: { usuario: UsuarioLogado; aoNavegar?: () => void }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-1">
      {itensDoMenu(usuario).map(({ nome, href, icone: Icone }) => {
        const ativo = estaAtivo(caminho, href);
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

/** Menu de cima (computador): ícones com nomes, ou só ícones. */
function NavegacaoTopo({ usuario, modo }: { usuario: UsuarioLogado; modo: ModoMenu }) {
  const caminho = usePathname();
  const soIcones = modo === 'icones';
  return (
    <nav aria-label="Menu principal" className="flex min-w-0 items-center gap-1 overflow-x-auto">
      {itensDoMenu(usuario).map(({ nome, href, icone: Icone }) => {
        const ativo = estaAtivo(caminho, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativo ? 'page' : undefined}
            aria-label={soIcones ? nome : undefined}
            title={soIcones ? nome : undefined}
            className={`relative flex shrink-0 items-center gap-2 rounded-xl text-sm font-medium transition-colors ${
              soIcones ? 'size-11 justify-center' : 'px-3 py-2'
            } ${ativo ? 'bg-marca-50 text-marca-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <Icone className={`size-5 ${ativo ? 'text-marca-600' : 'text-slate-400'}`} aria-hidden />
            {!soIcones && <span className="whitespace-nowrap">{nome}</span>}
            {ativo && !soIcones && <span className="absolute inset-x-3 -bottom-[5px] h-0.5 rounded-full bg-marca-600" aria-hidden />}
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

/** Moldura de todas as telas internas: barra de cima com o menu (no celular, gaveta). */
export function Casca({ children }: { children: ReactNode }) {
  const router = useRouter();
  const caminho = usePathname();
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const [modo, setModo] = useState<ModoMenu>('nomes');

  useEffect(() => {
    setModo(lerModo());
    buscarUsuarioAtual()
      .then(setUsuario)
      .catch(() => undefined); // a própria tela trata o login vencido
  }, []);

  useEffect(() => setMenuAberto(false), [caminho]);

  function alternarModo() {
    const novo: ModoMenu = modo === 'nomes' ? 'icones' : 'nomes';
    setModo(novo);
    try {
      localStorage.setItem(CHAVE_MODO, novo);
    } catch {
      // sem armazenamento: vale só nesta tela
    }
  }

  async function aoSair() {
    await sair().catch(() => undefined);
    router.replace('/login');
  }

  return (
    <div className="min-h-screen">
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
            <NavegacaoGaveta usuario={usuario} aoNavegar={() => setMenuAberto(false)} />
            <div className="mt-auto flex items-center gap-2.5 rounded-xl bg-slate-50 p-3">
              <Store className="size-4 shrink-0 text-slate-400" aria-hidden />
              <p className="truncate text-sm font-medium text-slate-700">{usuario.restaurante.nome}</p>
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 lg:gap-6 lg:px-8">
          <button
            onClick={() => setMenuAberto(true)}
            aria-label="Abrir menu"
            className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <Link href="/painel" aria-label="ERP Restaurante" title="ERP Restaurante" className="hidden shrink-0 lg:block">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-marca-400 to-marca-600 text-white shadow-sm">
              <UtensilsCrossed className="size-5" aria-hidden />
            </span>
          </Link>
          {usuario && (
            <p className="hidden max-w-44 shrink-0 truncate text-sm font-semibold text-slate-800 lg:block">{usuario.restaurante.nome}</p>
          )}
          <p className="min-w-0 truncate text-sm font-semibold text-slate-700 lg:hidden">{usuario?.restaurante.nome}</p>

          {usuario && (
            <div className="hidden min-w-0 flex-1 items-center gap-1 lg:flex">
              {modo === 'icones' && <NavegacaoTopo usuario={usuario} modo={modo} />}
              <button
                type="button"
                onClick={alternarModo}
                aria-label={modo === 'nomes' ? 'Mostrar só os ícones no menu' : 'Mostrar ícones com nomes no menu'}
                title={modo === 'nomes' ? 'Só ícones' : 'Ícones com nomes'}
                className="ml-auto grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-700"
              >
                {modo === 'nomes' ? <PanelTopClose className="size-4" aria-hidden /> : <PanelTopOpen className="size-4" aria-hidden />}
              </button>
            </div>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-3">
            {usuario && (
              <div className="hidden items-center gap-2.5 sm:flex" title={`${usuario.nome} · ${NOMES_PERFIS[usuario.perfil]}`}>
                <Iniciais nome={usuario.nome} />
                <div className={`leading-tight ${modo === 'icones' ? 'lg:hidden 2xl:block' : ''}`}>
                  <p className="text-sm font-medium">{usuario.nome}</p>
                  <p className="text-xs text-slate-500">{NOMES_PERFIS[usuario.perfil]}</p>
                </div>
              </div>
            )}
            <button
              onClick={aoSair}
              aria-label="Sair"
              title="Sair"
              className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="size-4" aria-hidden />
              <span className={modo === 'icones' ? 'lg:hidden 2xl:inline' : ''}>Sair</span>
            </button>
          </div>
        </div>
        {usuario && modo === 'nomes' && (
          <div className="mx-auto hidden h-12 max-w-[1600px] items-center px-4 lg:flex lg:px-6">
            <NavegacaoTopo usuario={usuario} modo={modo} />
          </div>
        )}
      </header>
      {children}
    </div>
  );
}
