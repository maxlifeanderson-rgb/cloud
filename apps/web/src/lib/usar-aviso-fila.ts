'use client';

import { EVENTO_FILA_MUDOU } from '@erp/shared';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL, lerSessao } from './api';

/**
 * Liga no WebSocket da API e chama `aoMudar` sempre que algum pedido do restaurante muda
 * (enviado, em preparo, pronto, entregue, cancelado). Também chama a cada `intervaloMs`
 * por segurança, caso a conexão caia. Devolve se a conexão está ao vivo.
 */
export function useAvisoFila(ativo: boolean, aoMudar: () => void, intervaloMs = 30000) {
  const [aoVivo, setAoVivo] = useState(false);
  const callback = useRef(aoMudar);
  callback.current = aoMudar;

  useEffect(() => {
    if (!ativo) return;
    const chamar = () => callback.current();
    const socket = io(API_URL, { path: '/ws', auth: { token: lerSessao()?.token }, transports: ['websocket'] });
    socket.on('connect', () => {
      setAoVivo(true);
      chamar();
    });
    socket.on('disconnect', () => setAoVivo(false));
    socket.on(EVENTO_FILA_MUDOU, chamar);
    const intervalo = setInterval(chamar, intervaloMs);
    return () => {
      clearInterval(intervalo);
      socket.disconnect();
    };
  }, [ativo, intervaloMs]);

  return aoVivo;
}
