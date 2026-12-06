'use client';

import { useLayoutEffect, useRef } from 'react';

/**
 * Atalhos de teclado da tela. A chave é o nome da tecla (e.key), como "F2", "Escape" ou "Enter".
 * Shift vira prefixo: "Shift+F9". Teclas F funcionam mesmo com o cursor num campo.
 */
export function useAtalhos(atalhos: Record<string, (e: KeyboardEvent) => void>, ativo = true) {
  const ref = useRef(atalhos);
  ref.current = atalhos;
  // useLayoutEffect: o atalho já vale no mesmo instante em que a tela aparece (antes do primeiro toque).
  useLayoutEffect(() => {
    if (!ativo) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const nome = `${e.shiftKey && e.key.length > 1 ? 'Shift+' : ''}${e.key}`;
      const acao = ref.current[nome];
      if (!acao) return;
      e.preventDefault();
      acao(e);
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [ativo]);
}
