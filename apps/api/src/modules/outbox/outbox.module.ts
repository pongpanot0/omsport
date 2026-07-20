import { Global, Module, forwardRef } from '@nestjs/common';
import { OutboxService } from './outbox.service';
import { OutboxDispatcher } from './outbox.dispatcher';
import { RealtimeModule } from '../realtime/realtime.module';

@Global()
@Module({
  imports: [forwardRef(() => RealtimeModule)],
  providers: [OutboxService, OutboxDispatcher],
  exports: [OutboxService],
})
export class OutboxModule {}
