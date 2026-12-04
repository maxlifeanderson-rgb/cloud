'use client';

import type { Area, UsuarioLogado } from '@erp/shared';
import { podeAcessar } from '@erp/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apagarSessao, buscarUsuarioAtual, ErroApi } from './api';

/** Carrega o usuário logado. Sem login, manda para /login; sem permissão para a área, volta ao painel. */
export function useUsuarioLogado(area?: Area) {
  const router = useRouter();
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    buscarUsuarioAtual()
      .then((u) => {
        if (area && !podeAcessar(u.perfil, area)) {
          router.replace('/painel');
          return;
        }
        setUsuario(u);
      })
      .catch((e) => {
        if (e instanceof ErroApi && e.status === 401) {
          apagarSessao();
          router.replace('/login');
        } else {
          setErro('Não foi possível carregar seus dados. Tente de novo.');
        }
      });
  }, [router, area]);

  return { usuario, erro };
}
