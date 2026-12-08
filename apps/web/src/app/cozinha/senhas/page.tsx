'use client';

import type { PainelSenhas, SenhaPainel } from '@erp/shared';
import { Megaphone, MonitorPlay, PackageCheck, ShoppingBag, Utensils } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Aviso, Cabecalho } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useAvisoFila } from '@/lib/usar-aviso-fila';
import { useUsuarioLogado } from '@/lib/usar-sessao';

function minutosDesde(iso: string, agora: number) {
  return Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 60000));
}

function abrirLetreiro() {
  window.open('/letreiro', 'letreiro-senhas');
}

/** Painel interno das senhas de balcão: acompanha o preparo e chama a senha no letreiro. */
export default function PainelDeSenhas() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('cozinha');
  const [painel, setPainel] = useState<PainelSenhas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [enviando, setEnviando] = useState<string | null>(null);
  const [digitada, setDigitada] = useState('');

  const carregar = useCallback(() => {
    chamarApi<PainelSenhas>('/cozinha/senhas')
      .then((p) => {
        setPainel(p);
        setAgora(Date.now());
        setErro(null);
      })
      .catch(() => setErro('Não foi possível atualizar as senhas. Tentando de novo…'));
  }, []);

  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);
  const aoVivo = useAvisoFila(!!usuario, carregar);

  async function acao(s: SenhaPainel, tipo: 'chamar' | 'entregar') {
    setEnviando(`${s.comandaId}:${tipo}`);
    setErro(null);
    try {
      await chamarApi(`/cozinha/senhas/${s.comandaId}/${tipo}`, { method: 'POST' });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível atualizar a senha');
    } finally {
      setEnviando(null);
      carregar();
    }
  }

  function chamarDigitada() {
    const numero = Number(digitada);
    const s = [...(painel?.prontas ?? []), ...(painel?.preparando ?? [])].find((x) => x.senha === numero);
    if (!s) {
      setErro(`Senha ${digitada} não está no painel`);
      return;
    }
    setDigitada('');
    void acao(s, 'chamar');
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!painel) return <p className="p-6 text-slate-500">Carregando…</p>;

  return (
    <main className="flex min-h-screen flex-col gap-4 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Cabecalho titulo="Senhas" voltarPara="/cozinha" />
        <div className="flex flex-wrap items-center gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (digitada) chamarDigitada();
            }}
            className="flex items-center gap-2"
          >
            <input
              aria-label="Senha para chamar"
              inputMode="numeric"
              placeholder="Nº da senha"
              value={digitada}
              onChange={(e) => setDigitada(e.target.value.replace(/\D/g, '').slice(0, 3))}
              className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
            />
            <button type="submit" disabled={!digitada} className="rounded-lg bg-marca-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              Chamar
            </button>
          </form>
          <button
            onClick={abrirLetreiro}
            className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <MonitorPlay className="size-4" aria-hidden /> Abrir letreiro
          </button>
          <span className={`text-sm ${aoVivo ? 'text-green-700' : 'text-amber-700'}`}>{aoVivo ? '● Ao vivo' : '○ Reconectando…'}</span>
        </div>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="grid flex-1 gap-4 md:grid-cols-2">
        <Coluna titulo="Em preparo" quantidade={painel.preparando.length} vazio="Nenhum pedido em preparo.">
          {painel.preparando.map((s) => (
            <Cartao key={s.comandaId} s={s} agora={agora} cor="border-amber-400">
              <ul className="flex flex-col gap-0.5 text-sm">
                {s.itens.map((i, n) => (
                  <li key={n} className={i.status === 'pronto' ? 'text-slate-400 line-through' : ''}>
                    <span className="font-semibold">{i.quantidade}×</span> {i.nome}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => acao(s, 'chamar')}
                disabled={enviando === `${s.comandaId}:chamar`}
                className="flex items-center justify-center gap-2 rounded-lg bg-marca-600 py-3 font-semibold text-white disabled:opacity-60"
              >
                <Megaphone className="size-5" aria-hidden /> Pronto e chamar
              </button>
            </Cartao>
          ))}
        </Coluna>

        <Coluna titulo="Prontas" quantidade={painel.prontas.length} vazio="Nenhuma senha esperando retirada.">
          {painel.prontas.map((s) => (
            <Cartao key={s.comandaId} s={s} agora={agora} cor="border-green-500">
              <p className="text-sm text-slate-600">
                {s.chamadaEm ? `Chamada há ${minutosDesde(s.chamadaEm, agora)} min` : 'Pronta, ainda não chamada'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => acao(s, 'chamar')}
                  disabled={enviando === `${s.comandaId}:chamar`}
                  className="flex items-center justify-center gap-2 rounded-lg bg-marca-600 py-3 font-semibold text-white disabled:opacity-60"
                >
                  <Megaphone className="size-5" aria-hidden /> {s.chamadaEm ? 'Chamar de novo' : 'Chamar'}
                </button>
                <button
                  onClick={() => acao(s, 'entregar')}
                  disabled={enviando === `${s.comandaId}:entregar`}
                  className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-3 font-semibold text-white disabled:opacity-60"
                >
                  <PackageCheck className="size-5" aria-hidden /> Entregue
                </button>
              </div>
            </Cartao>
          ))}
        </Coluna>
      </div>
    </main>
  );
}

function Coluna({ titulo, quantidade, vazio, children }: { titulo: string; quantidade: number; vazio: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="flex min-w-0 flex-col gap-3 rounded-xl bg-slate-100 p-3">
      <h2 className="font-bold">
        {titulo} <span className="font-normal text-slate-500">({quantidade})</span>
      </h2>
      {quantidade === 0 && <p className="text-sm text-slate-500">{vazio}</p>}
      <div className="grid gap-3 xl:grid-cols-2">{children}</div>
    </section>
  );
}

function Cartao({ s, agora, cor, children }: { s: SenhaPainel; agora: number; cor: string; children: React.ReactNode }) {
  return (
    <article aria-label={`Senha ${s.senha}`} className={`flex flex-col gap-2 rounded-xl border-l-4 bg-white p-3 shadow-sm ${cor}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-4xl leading-none font-black tabular-nums">{s.senha}</p>
          <p className="truncate text-sm font-medium text-slate-700">{s.nomeCliente ?? 'Sem nome'}</p>
        </div>
        <div className="flex flex-col items-end gap-1 text-xs">
          <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 font-medium text-slate-700">
            {s.paraViagem ? <ShoppingBag className="size-3.5" aria-hidden /> : <Utensils className="size-3.5" aria-hidden />}
            {s.paraViagem ? 'Viagem' : 'No local'}
          </span>
          <span className="text-slate-500">{minutosDesde(s.abertaEm, agora)} min</span>
        </div>
      </header>
      {children}
    </article>
  );
}
