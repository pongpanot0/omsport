import { Injectable, Logger } from '@nestjs/common';

export type RealtimeEmitInput = {
  organizationId: string;
  eventType: string;
  eventVersion: number;
  payload: Record<string, unknown>;
  userIds?: string[];
};

/**
 * Thin emitter seam used by the outbox dispatcher.
 * RealtimeGateway registers itself as the sink when websockets are available.
 */
@Injectable()
export class RealtimeEmitter {
  private readonly logger = new Logger(RealtimeEmitter.name);
  private sink:
    | ((input: RealtimeEmitInput) => Promise<void> | void)
    | null = null;

  register(sink: (input: RealtimeEmitInput) => Promise<void> | void) {
    this.sink = sink;
  }

  async emit(input: RealtimeEmitInput) {
    if (!this.sink) {
      this.logger.debug(
        `No realtime sink; dropping ${input.eventType} for org ${input.organizationId}`,
      );
      return;
    }
    await this.sink(input);
  }
}
