'use client';

import { NOMES_PERFIS, PERFIS, type Perfil, type UsuarioLogado, type UsuarioResumo } from '@erp/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Aviso, Botao, Campo, Selecao } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';

/** Formulário de criar (sem `existente`) ou editar usuário. */
export function FormularioUsuario({ logado, existente }: { logado: UsuarioLogado; existente?: UsuarioResumo }) {
  const router = useRouter();
  const [nome, setNome] = useState(existente?.nome ?? '');
  const [email, setEmail] = useState(existente?.email ?? '');
  const [perfil, setPerfil] = useState<Perfil>(existente?.perfil ?? 'garcom');
  const [ativo, setAtivo] = useState(existente?.ativo ?? true);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const ehVoceMesmo = existente?.id === logado.id;
  // Gerente não mexe em dono nem cria dono.
  const perfisPermitidos = PERFIS.filter((p) => logado.perfil === 'dono' || p !== 'dono');

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      if (existente) {
        await chamarApi(`/usuarios/${existente.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ nome, perfil, ativo, senha }),
        });
      } else {
        await chamarApi('/usuarios', { method: 'POST', body: JSON.stringify({ nome, email, perfil, senha }) });
      }
      router.push('/painel/usuarios');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar');
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5" noValidate>
      <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
      <Campo
        rotulo="E-mail"
        type="email"
        value={email}
        disabled={Boolean(existente)}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Selecao
        rotulo="Perfil"
        value={perfil}
        disabled={ehVoceMesmo}
        onChange={(e) => setPerfil(e.target.value as Perfil)}
      >
        {perfisPermitidos.map((p) => (
          <option key={p} value={p}>
            {NOMES_PERFIS[p]}
          </option>
        ))}
      </Selecao>
      <Campo
        rotulo={existente ? 'Nova senha (deixe em branco para manter)' : 'Senha (mínimo 8 caracteres)'}
        type="password"
        autoComplete="new-password"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
      />
      {existente && !ehVoceMesmo && (
        <label className="flex items-center gap-3">
          <input type="checkbox" className="h-5 w-5" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          <span>Usuário ativo (desmarque para bloquear o acesso)</span>
        </label>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Botao type="submit" disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar'}
      </Botao>
    </form>
  );
}
