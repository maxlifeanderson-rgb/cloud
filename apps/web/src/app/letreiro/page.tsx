'use client';

import { primeiroNome, type PainelSenhas, type SenhaPainel } from '@erp/shared';
import { Maximize, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chamarApi } from '@/lib/api';
import { useAvisoFila } from '@/lib/usar-aviso-fila';
import { useUsuarioLogado } from '@/lib/usar-sessao';

/** Tempo que a senha chamada fica em destaque na tela inteira. */
const DESTAQUE_MS = 8000;

interface Chamada {
  chamadaEm: string;
  senha: number;
  nome: string | null;
}

/** "Plim-plom" de duas notas, feito no próprio navegador (sem arquivo de som). */
function tocarCampainha(audio: AudioContext) {
  const inicio = audio.currentTime + 0.05;
  [
    [880, 0],
    [660, 0.45],
  ].forEach(([freq, atraso]) => {
    const osc = audio.createOscillator();
    const volume = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq!;
    volume.gain.setValueAtTime(0.0001, inicio + atraso!);
    volume.gain.exponentialRampToValueAtTime(0.6, inicio + atraso! + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, inicio + atraso! + 1.1);
    osc.connect(volume).connect(audio.destination);
    osc.start(inicio + atraso!);
    osc.stop(inicio + atraso! + 1.2);
  });
}

/** Fala a senha em voz alta (se o navegador tiver voz em português). */
function falar(chamada: Chamada) {
  if (!('speechSynthesis' in window)) return;
  const frase = new SpeechSynthesisUtterance(`Senha ${chamada.senha}${chamada.nome ? `, ${chamada.nome}` : ''}`);
  frase.lang = 'pt-BR';
  frase.rate = 0.9;
  const voz = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('pt'));
  if (voz) frase.voice = voz;
  window.speechSynthesis.speak(frase);
}

/**
 * Letreiro para o cliente, aberto numa aba no monitor (tela cheia).
 * Mostra quem está em preparo e quem já pode retirar; quando a cozinha chama uma senha,
 * ela aparece bem grande com campainha e voz.
 */
export default function Letreiro() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('cozinha');
  const [painel, setPainel] = useState<PainelSenhas | null>(null);
  const [semConexao, setSemConexao] = useState(false);
  const [ativado, setAtivado] = useState(false);
  const [destaque, setDestaque] = useState<Chamada | null>(null);
  const fila = useRef<Chamada[]>([]);
  const vistas = useRef<Map<string, string> | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const somLigado = useRef(false);

  const anunciar = useCallback((c: Chamada) => {
    setDestaque(c);
    if (somLigado.current && audio.current) {
      tocarCampainha(audio.current);
      setTimeout(() => falar(c), 1200);
    }
  }, []);

  const carregar = useCallback(() => {
    chamarApi<PainelSenhas>('/cozinha/senhas')
      .then((p) => {
        // Na primeira leitura só guarda o que já foi chamado; depois, cada chamada nova é anunciada.
        const anteriores = vistas.current;
        const atuais = new Map<string, string>();
        const novas: Chamada[] = [];
        for (const s of p.prontas) {
          if (!s.chamadaEm) continue;
          atuais.set(s.comandaId, s.chamadaEm);
          if (anteriores && anteriores.get(s.comandaId) !== s.chamadaEm) {
            novas.push({ chamadaEm: s.chamadaEm, senha: s.senha, nome: primeiroNome(s.nomeCliente) });
          }
        }
        vistas.current = atuais;
        novas.sort((a, b) => a.chamadaEm.localeCompare(b.chamadaEm));
        fila.current.push(...novas);
        setPainel(p);
        setSemConexao(false);
      })
      .catch(() => setSemConexao(true));
  }, []);

  useEffect(() => {
    if (usuario) carregar();
  }, [usuario, carregar]);
  const aoVivo = useAvisoFila(!!usuario, carregar, 15000);

  // Mostra uma chamada de cada vez, cada uma por alguns segundos.
  useEffect(() => {
    if (destaque) return;
    const t = setInterval(() => {
      const proxima = fila.current.shift();
      if (proxima) anunciar(proxima);
    }, 300);
    return () => clearInterval(t);
  }, [destaque, anunciar]);
  useEffect(() => {
    if (!destaque) return;
    const t = setTimeout(() => setDestaque(null), DESTAQUE_MS);
    return () => clearTimeout(t);
  }, [destaque]);

  function ativar() {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
      somLigado.current = true;
      tocarCampainha(audio.current);
    } catch {
      // sem som neste aparelho: o letreiro funciona só com a imagem
    }
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    setAtivado(true);
  }

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;

  const chamadas = painel?.prontas.filter((s) => s.chamadaEm) ?? [];
  // Pronto mas ainda não chamado continua "preparando" para o cliente.
  const preparando = [...(painel?.preparando ?? []), ...(painel?.prontas.filter((s) => !s.chamadaEm) ?? [])].sort((a, b) =>
    a.abertaEm.localeCompare(b.abertaEm),
  );
  const [ultima, ...outras] = chamadas;

  return (
    <main className="fixed inset-0 flex flex-col bg-slate-950 text-white select-none">
      <header className="flex items-center justify-between bg-marca-600 px-8 py-4">
        <h1 className="text-3xl font-black tracking-tight lg:text-4xl">Acompanhe seu pedido</h1>
        <span className={`text-sm ${aoVivo && !semConexao ? 'text-marca-100' : 'font-semibold text-yellow-200'}`}>
          {aoVivo && !semConexao ? '● ao vivo' : '○ reconectando…'}
        </span>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[2fr_3fr]">
        <section aria-label="Preparando" className="flex min-h-0 flex-col gap-6 border-r border-white/10 p-8">
          <h2 className="text-3xl font-bold text-amber-300 uppercase lg:text-4xl">Preparando</h2>
          <ul className="grid grid-cols-3 content-start gap-4 overflow-hidden">
            {preparando.map((s) => (
              <li key={s.comandaId} className="rounded-2xl bg-white/5 py-3 text-center text-5xl font-black text-white/80 tabular-nums lg:text-6xl">
                {s.senha}
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Pronto" className="flex min-h-0 flex-col gap-6 p-8">
          <h2 className="text-3xl font-bold text-emerald-400 uppercase lg:text-4xl">Pronto, pode retirar</h2>
          {ultima ? (
            <div className="flex flex-col items-center justify-center rounded-3xl bg-emerald-500 py-6 text-slate-950">
              <p aria-label="Última senha chamada" className="text-[9rem] leading-none font-black tabular-nums lg:text-[12rem]">
                {ultima.senha}
              </p>
              {primeiroNome(ultima.nomeCliente) && <p className="text-4xl font-bold lg:text-5xl">{primeiroNome(ultima.nomeCliente)}</p>}
            </div>
          ) : (
            <p className="text-2xl text-white/50">Assim que seu pedido ficar pronto, a senha aparece aqui.</p>
          )}
          <ul className="grid grid-cols-4 content-start gap-4 overflow-hidden">
            {outras.map((s: SenhaPainel) => (
              <li key={s.comandaId} className="rounded-2xl bg-emerald-500/15 py-3 text-center text-5xl font-black text-emerald-300 tabular-nums lg:text-6xl">
                {s.senha}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {destaque && (
        <div role="alert" aria-label="Senha chamada" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-emerald-500 text-slate-950">
          <p className="text-5xl font-bold uppercase lg:text-6xl">Senha</p>
          <p className="animate-pulse text-[14rem] leading-none font-black tabular-nums lg:text-[20rem]">{destaque.senha}</p>
          {destaque.nome && <p className="text-6xl font-bold lg:text-7xl">{destaque.nome}</p>}
          <p className="text-3xl font-semibold lg:text-4xl">Retire seu pedido no balcão</p>
        </div>
      )}

      {!ativado && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90">
          <button
            onClick={ativar}
            className="flex flex-col items-center gap-4 rounded-3xl bg-marca-600 px-12 py-10 text-center text-white shadow-2xl hover:bg-marca-700"
          >
            <span className="flex gap-4">
              <Volume2 className="size-12" aria-hidden />
              <Maximize className="size-12" aria-hidden />
            </span>
            <span className="text-3xl font-bold">Ligar o letreiro</span>
            <span className="max-w-md text-lg text-marca-100">Liga o som da chamada e coloca em tela cheia. Arraste esta aba para o monitor antes de clicar.</span>
          </button>
        </div>
      )}
    </main>
  );
}
