'use client';

import { loginSchema } from '@erp/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { entrar, ErroApi, guardarSessao } from '@/lib/api';

export default function PaginaLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    const dados = loginSchema.safeParse({ email, senha });
    if (!dados.success) {
      setErro(dados.error.issues[0]?.message ?? 'Confira os dados');
      return;
    }
    setEnviando(true);
    try {
      guardarSessao(await entrar(dados.data.email, dados.data.senha));
      router.push('/painel');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível conectar ao servidor');
      setEnviando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <h1 className="mb-6 text-center text-2xl font-bold">ERP Restaurante</h1>
      <form onSubmit={aoEnviar} className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5" noValidate>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">E-mail</span>
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-3 text-base"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Senha</span>
          <input
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-3 text-base"
          />
        </label>
        {erro && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            {erro}
          </p>
        )}
        <button
          type="submit"
          disabled={enviando}
          className="rounded-lg bg-marca-600 py-3 font-semibold text-white disabled:opacity-60"
        >
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
