import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import { Server, Socket } from 'socket.io';
import type { Env } from '../../config/env.schema';
import type { JwtPayload } from '../auth/types';
import { RealtimeEmitter, type RealtimeEmitInput } from './realtime.emitter';

type AuthedSocket = Socket & {
  data: {
    userId?: string;
    organizationId?: string;
    role?: string;
  };
};

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/',
})
@Injectable()
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly emitter: RealtimeEmitter,
  ) {}

  async onModuleInit() {
    this.emitter.register((input) => this.publish(input));

    const redisUrl = this.config.get('REDIS_URL');
    if (!redisUrl) {
      this.logger.warn('REDIS_URL unset; Socket.io runs in single-instance mode');
      return;
    }

    try {
      const pub = createClient({ url: redisUrl });
      const sub = pub.duplicate();
      await Promise.all([pub.connect(), sub.connect()]);
      this.server.adapter(createAdapter(pub, sub));
      this.logger.log('Socket.io Redis adapter connected');
    } catch (error) {
      this.logger.warn(
        `Redis adapter unavailable; continuing single-instance (${
          error instanceof Error ? error.message : 'unknown'
        })`,
      );
    }
  }

  async handleConnection(client: AuthedSocket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        (typeof client.handshake.headers.authorization === 'string'
          ? client.handshake.headers.authorization.replace(/^Bearer\s+/i, '')
          : undefined);
      if (!token) {
        client.disconnect(true);
        return;
      }
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
      });
      client.data.userId = payload.sub;
      client.data.organizationId = payload.organizationId;
      client.data.role = payload.role;
      await client.join(`org:${payload.organizationId}`);
      await client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: AuthedSocket) {
    // rooms cleaned automatically
  }

  @SubscribeMessage('ping')
  handlePing(@ConnectedSocket() client: AuthedSocket, @MessageBody() _body: unknown) {
    return { event: 'pong', data: { userId: client.data.userId } };
  }

  publish(input: RealtimeEmitInput) {
    const envelope = {
      eventType: input.eventType,
      eventVersion: input.eventVersion,
      organizationId: input.organizationId,
      occurredAt: new Date().toISOString(),
      payload: input.payload,
    };

    if (input.userIds?.length) {
      for (const userId of input.userIds) {
        this.server.to(`user:${userId}`).emit(input.eventType, envelope);
      }
      return;
    }

    this.server.to(`org:${input.organizationId}`).emit(input.eventType, envelope);
  }
}
