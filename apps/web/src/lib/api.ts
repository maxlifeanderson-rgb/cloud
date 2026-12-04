'use client';

import type { RespostaLogin, UsuarioLogado } from '@erp/shared';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const CHAVE_SESSAO = 'erp.sessao';

export class ErroApi extends Error {
  constructor(
    public readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export function lerSessao(): RespostaLogin | null {
  try {
    const bruto = localStorage.getItem(CHAVE_SESSAO);
    return bruto ? (JSON.parse(bruto) as RespostaLogin) : null;
  } catch {
    return null;
  }
}

export function guardarSessao(sessao: RespostaLogin) {
  localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
}

export function apagarSessao() {
  localStorage.removeItem(CHAVE_SESSAO);
}

/** Chama a API já com o token do usuário logado. */
export async function chamarApi<T>(caminho: string, opcoes: RequestInit = {}): Promise<T> {
  const token = lerSessao()?.token;
  const resposta = await fetch(`${API_URL}${caminho}`, {
    ...opcoes,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opcoes.headers,
    },
  });
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}));
    const mensagem = typeof corpo.message === 'string' ? corpo.message : 'Algo deu errado. Tente de novo.';
    throw new ErroApi(resposta.status, mensagem);
  }
  if (resposta.status === 204) return undefined as T;
  return (await resposta.json()) as T;
}

export function entrar(email: string, senha: string) {
  return chamarApi<RespostaLogin>('/auth/login', { method: 'POST', body: JSON.stringify({ email, senha }) });
}

export function buscarUsuarioAtual() {
  return chamarApi<UsuarioLogado>('/auth/eu');
}

export async function sair() {
  try {
    await chamarApi<void>('/auth/sair', { method: 'POST' });
  } finally {
    apagarSessao();
  }
}
