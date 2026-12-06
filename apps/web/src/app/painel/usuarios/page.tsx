'use client';

import {
  AREAS,
  areasPadrao,
  DESCRICOES_AREAS,
  formatarData,
  LISTA_AREAS,
  NOMES_PERFIS,
  PERFIS_CONFIGURAVEIS,
  type Area,
  type Perfil,
  type PerfisAcesso,
  type UsuarioResumo,
} from '@erp/shared';
import { ChevronRight, Lock, RotateCcw, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Aviso, Cabecalho, Chave } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Aba = 'equipe' | 'perfis';

const CORES_PERFIS: Record<Perfil, string> = {
  dono: 'bg-marca-100 text-marca-800',
  gerente: 'bg-violet-100 text-violet-800',
  caixa: 'bg-emerald-100 text-emerald-800',
  garcom: 'bg-sky-100 text-sky-800',
  cozinha: 'bg-amber-100 text-amber-800',
};

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes.at(-1)?.[0] ?? '') : '')).toUpperCase();
}

function Equipe({ usuarios }: { usuarios: UsuarioResumo[] }) {
  const [busca, setBusca] = useState('');
  const [perfil, setPerfil] = useState<Perfil | 'todos'>('todos');

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return usuarios.filter(
      (u) =>
        (perfil === 'todos' || u.perfil === perfil) &&
        (!termo || u.nome.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo)),
    );
  }, [usuarios, busca, perfil]);

  const filtros: { id: Perfil | 'todos'; nome: string; n: number }[] = [
    { id: 'todos', nome: 'Todos', n: usuarios.length },
    ...(Object.keys(NOMES_PERFIS) as Perfil[])
      .map((p) => ({ id: p, nome: NOMES_PERFIS[p], n: usuarios.filter((u) => u.perfil === p).length }))
      .filter((f) => f.n > 0),
  ];

  return (
    <div className="flex flex-col gap-4">
      <label className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome ou e-mail"
          aria-label="Buscar na equipe"
          className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-3 pl-10 shadow-sm focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
        />
      </label>

      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtrar por perfil">
        {filtros.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={perfil === f.id}
            onClick={() => setPerfil(f.id)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
              perfil === f.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/5 hover:bg-slate-50'
            }`}
          >
            {f.nome}
            <span className={perfil === f.id ? 'text-white/70' : 'text-slate-400'}>{f.n}</span>
          </button>
        ))}
      </div>

      {filtrados.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-slate-500 shadow-sm ring-1 ring-slate-900/5">Ninguém encontrado.</p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
          {filtrados.map((u) => (
            <li key={u.id}>
              <Link
                href={`/painel/usuarios/${u.id}`}
                className={`flex items-center gap-3 p-4 transition hover:bg-slate-50 ${u.ativo ? '' : 'opacity-60'}`}
              >
                <span className={`grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold ${CORES_PERFIS[u.perfil]}`} aria-hidden>
                  {iniciais(u.nome)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{u.nome}</p>
                  <p className="truncate text-sm text-slate-500">{u.email}</p>
                </div>
                <div className="hidden text-right text-sm text-slate-500 sm:block">
                  {!u.ativo ? 'Desativado' : u.ultimoLoginEm ? `Último acesso ${formatarData(new Date(u.ultimoLoginEm))}` : 'Nunca entrou'}
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${CORES_PERFIS[u.perfil]}`}>
                  {NOMES_PERFIS[u.perfil]}
                </span>
                <ChevronRight className="size-5 shrink-0 text-slate-300" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PerfisDeAcesso({ podeEditar }: { podeEditar: boolean }) {
  const [salvos, setSalvos] = useState<PerfisAcesso | null>(null);
  const [rascunho, setRascunho] = useState<PerfisAcesso | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'erro' | 'sucesso'; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    chamarApi<PerfisAcesso>('/permissoes')
      .then((p) => {
        setSalvos(p);
        setRascunho(p);
      })
      .catch(() => setAviso({ tipo: 'erro', texto: 'Não foi possível carregar os perfis' }));
  }, []);

  if (!rascunho || !salvos) return aviso ? <Aviso tipo="erro">{aviso.texto}</Aviso> : <p className="text-slate-500">Carregando…</p>;

  const alterado = JSON.stringify(rascunho) !== JSON.stringify(salvos);

  function alternar(perfil: (typeof PERFIS_CONFIGURAVEIS)[number], area: Area) {
    setAviso(null);
    setRascunho((r) => {
      if (!r) return r;
      const atual = r[perfil];
      const novas = atual.includes(area) ? atual.filter((a) => a !== area) : [...atual, area];
      return { ...r, [perfil]: LISTA_AREAS.filter((a) => novas.includes(a)) };
    });
  }

  function restaurarPadrao() {
    setAviso(null);
    setRascunho(Object.fromEntries(PERFIS_CONFIGURAVEIS.map((p) => [p, areasPadrao(p)])) as PerfisAcesso);
  }

  async function salvar() {
    setSalvando(true);
    try {
      const novo = await chamarApi<PerfisAcesso>('/permissoes', { method: 'PUT', body: JSON.stringify(rascunho) });
      setSalvos(novo);
      setRascunho(novo);
      setAviso({ tipo: 'sucesso', texto: 'Perfis salvos. Quem já está usando o sistema vê a mudança ao abrir a próxima tela.' });
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof ErroApi ? e.message : 'Não foi possível salvar' });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 pb-24">
      <p className="text-sm text-slate-600">
        {podeEditar
          ? 'Escolha o que cada perfil pode abrir. Os perfis já vêm com o acesso mais comum nos restaurantes, e você pode ajustar quando quiser.'
          : 'Veja o que cada perfil pode abrir. Só o dono altera os perfis.'}
      </p>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5 lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className={`grid size-10 place-items-center rounded-xl ${CORES_PERFIS.dono}`}>
              <Lock className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="font-semibold">{NOMES_PERFIS.dono}</h3>
              <p className="text-sm text-slate-500">Acesso total, sempre. É o único que altera os dados da empresa e os perfis.</p>
            </div>
          </div>
        </section>

        {PERFIS_CONFIGURAVEIS.map((perfil) => (
          <section key={perfil} aria-label={`Perfil ${NOMES_PERFIS[perfil]}`} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 font-semibold">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${CORES_PERFIS[perfil]}`}>{NOMES_PERFIS[perfil]}</span>
              </h3>
              <span className="text-sm text-slate-500">
                {rascunho[perfil].length} de {LISTA_AREAS.length} áreas
              </span>
            </div>
            <ul className="divide-y divide-slate-100">
              {LISTA_AREAS.map((area) => (
                <li key={area} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{AREAS[area].nome}</p>
                    <p className="text-xs text-slate-500">{DESCRICOES_AREAS[area]}</p>
                  </div>
                  <Chave
                    ligada={rascunho[perfil].includes(area)}
                    aoMudar={() => alternar(perfil, area)}
                    rotulo={`${NOMES_PERFIS[perfil]}: ${AREAS[area].nome}`}
                    desativada={!podeEditar}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {podeEditar && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
            <button
              type="button"
              onClick={restaurarPadrao}
              className="flex items-center gap-2 rounded-xl px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="size-4" aria-hidden />
              Restaurar padrão
            </button>
            <button
              type="button"
              onClick={salvar}
              disabled={!alterado || salvando}
              className="rounded-xl bg-marca-600 px-5 py-2.5 font-semibold text-white shadow-sm hover:bg-marca-700 disabled:opacity-50"
            >
              {salvando ? 'Salvando…' : 'Salvar perfis'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PaginaUsuarios() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('usuarios');
  const [usuarios, setUsuarios] = useState<UsuarioResumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>('equipe');

  useEffect(() => {
    if (!usuario) return;
    chamarApi<UsuarioResumo[]>('/usuarios')
      .then(setUsuarios)
      .catch(() => setErro('Não foi possível carregar os usuários'));
  }, [usuario]);

  if (erroSessao || erro) return <p className="p-6 text-red-800">{erroSessao ?? erro}</p>;
  if (!usuarios || !usuario) return <p className="p-6 text-slate-500">Carregando…</p>;

  const ativos = usuarios.filter((u) => u.ativo).length;
  const abas: { id: Aba; nome: string; icone: typeof Users }[] = [
    { id: 'equipe', nome: 'Equipe', icone: Users },
    { id: 'perfis', nome: 'Perfis de acesso', icone: ShieldCheck },
  ];

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Cabecalho titulo="Usuários" />
          <p className="pl-[52px] text-sm text-slate-500">
            {ativos} {ativos === 1 ? 'pessoa ativa' : 'pessoas ativas'} na equipe
          </p>
        </div>
        <Link
          href="/painel/usuarios/novo"
          className="flex items-center gap-2 rounded-xl bg-marca-600 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-marca-700"
        >
          <UserPlus className="size-5" aria-hidden />
          Novo usuário
        </Link>
      </div>

      <div role="tablist" aria-label="Seções" className="flex gap-1 self-start rounded-xl bg-slate-200/70 p-1">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              aba === a.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <a.icone className="size-4" aria-hidden />
            {a.nome}
          </button>
        ))}
      </div>

      {aba === 'equipe' ? <Equipe usuarios={usuarios} /> : <PerfisDeAcesso podeEditar={usuario.perfil === 'dono'} />}
    </main>
  );
}
