'use client';

import { formatarCnpj, restauranteEdicaoSchema, UFS, type RestauranteDados } from '@erp/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Aviso, Botao, Cabecalho, Campo, Selecao } from '@/components/ui';
import { chamarApi, ErroApi } from '@/lib/api';
import { useUsuarioLogado } from '@/lib/usar-sessao';

type Formulario = Record<Exclude<keyof RestauranteDados, 'id'>, string>;

function paraFormulario(r: RestauranteDados): Formulario {
  return {
    nome: r.nome,
    nomeFantasia: r.nomeFantasia ?? '',
    cnpj: formatarCnpj(r.cnpj),
    inscricaoEstadual: r.inscricaoEstadual ?? '',
    telefone: r.telefone ?? '',
    cep: r.cep ?? '',
    logradouro: r.logradouro ?? '',
    numero: r.numero ?? '',
    complemento: r.complemento ?? '',
    bairro: r.bairro ?? '',
    cidade: r.cidade ?? '',
    uf: r.uf ?? '',
  };
}

export default function PaginaRestaurante() {
  const { usuario, erro: erroSessao } = useUsuarioLogado('restaurante');
  const [form, setForm] = useState<Formulario | null>(null);
  const [mensagem, setMensagem] = useState<{ tipo: 'erro' | 'sucesso'; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const podeEditar = usuario?.perfil === 'dono';

  useEffect(() => {
    if (!usuario) return;
    chamarApi<RestauranteDados>('/restaurante')
      .then((r) => setForm(paraFormulario(r)))
      .catch(() => setMensagem({ tipo: 'erro', texto: 'Não foi possível carregar os dados' }));
  }, [usuario]);

  if (erroSessao) return <p className="p-6 text-red-800">{erroSessao}</p>;
  if (!form) return <p className="p-6 text-slate-500">Carregando…</p>;

  const alterar = (campo: keyof Formulario) => (e: { target: { value: string } }) =>
    setForm({ ...form, [campo]: e.target.value });

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setMensagem(null);
    const dados = restauranteEdicaoSchema.safeParse(form);
    if (!dados.success) {
      setMensagem({ tipo: 'erro', texto: dados.error.issues[0]?.message ?? 'Confira os dados' });
      return;
    }
    setSalvando(true);
    try {
      const r = await chamarApi<RestauranteDados>('/restaurante', { method: 'PUT', body: JSON.stringify(form) });
      setForm(paraFormulario(r));
      setMensagem({ tipo: 'sucesso', texto: 'Dados salvos' });
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: e instanceof ErroApi ? e.message : 'Não foi possível salvar' });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <Cabecalho titulo="Dados do restaurante" />
      {!podeEditar && <Aviso tipo="erro">Só o dono pode alterar estes dados.</Aviso>}
      <form onSubmit={salvar} className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5" noValidate>
        <fieldset disabled={!podeEditar} className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Razão social" value={form.nome} onChange={alterar('nome')} />
          <Campo rotulo="Nome fantasia" value={form.nomeFantasia} onChange={alterar('nomeFantasia')} />
          <Campo rotulo="CNPJ" inputMode="numeric" value={form.cnpj} onChange={alterar('cnpj')} />
          <Campo rotulo="Inscrição estadual" value={form.inscricaoEstadual} onChange={alterar('inscricaoEstadual')} />
          <Campo rotulo="Telefone" inputMode="tel" value={form.telefone} onChange={alterar('telefone')} />
          <Campo rotulo="CEP" inputMode="numeric" value={form.cep} onChange={alterar('cep')} />
          <Campo rotulo="Rua" value={form.logradouro} onChange={alterar('logradouro')} />
          <Campo rotulo="Número" value={form.numero} onChange={alterar('numero')} />
          <Campo rotulo="Complemento" value={form.complemento} onChange={alterar('complemento')} />
          <Campo rotulo="Bairro" value={form.bairro} onChange={alterar('bairro')} />
          <Campo rotulo="Cidade" value={form.cidade} onChange={alterar('cidade')} />
          <Selecao rotulo="UF" value={form.uf} onChange={alterar('uf')}>
            <option value="">Selecione</option>
            {UFS.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </Selecao>
        </fieldset>
        {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
        {podeEditar && (
          <Botao type="submit" disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Botao>
        )}
      </form>
    </main>
  );
}
