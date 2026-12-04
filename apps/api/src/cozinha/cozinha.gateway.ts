import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { EVENTO_FILA_MUDOU } from '@erp/shared';
import type { Subscription } from 'rxjs';
import type { Server, Socket } from 'socket.io';
import { hashToken } from '../auth/token';
import { PrismaService } from '../prisma/prisma.service';
import { EventosPedidos } from './eventos.service';

/**
 * WebSocket da cozinha e do salão. O navegador conecta mandando o token de login;
 * cada conexão entra só na "sala" do próprio restaurante e recebe o aviso "fila:mudou".
 * O aviso não leva dados: a tela busca a fila de novo pela API (que respeita perfis e RLS).
 */
@WebSocketGateway({ path: '/ws', cors: { origin: process.env.WEB_URL ?? 'http://localhost:3000', credentials: true } })
export class CozinhaGateway implements OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  @WebSocketServer() servidor!: Server;
  private readonly log = new Logger('CozinhaGateway');
  private inscricao?: Subscription;

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosPedidos,
  ) {}

  onModuleInit() {
    this.inscricao = this.eventos.filaMudou$.subscribe((restauranteId) => {
      this.servidor?.to(`restaurante:${restauranteId}`).emit(EVENTO_FILA_MUDOU);
    });
  }

  onModuleDestroy() {
    this.inscricao?.unsubscribe();
  }

  async handleConnection(cliente: Socket) {
    const token = typeof cliente.handshake.auth?.token === 'string' ? cliente.handshake.auth.token : null;
    if (!token) return cliente.disconnect(true);
    const sessao = await this.prisma.sessao.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { usuario: true },
    });
    if (!sessao || sessao.revogadaEm || sessao.expiraEm <= new Date() || !sessao.usuario.ativo) {
      return cliente.disconnect(true);
    }
    await cliente.join(`restaurante:${sessao.restauranteId}`);
    this.log.debug(`Conectado: ${sessao.usuario.nome}`);
  }
}
