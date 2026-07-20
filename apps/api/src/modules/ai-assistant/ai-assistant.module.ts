import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module';
import { AiAssistantController } from './ai-assistant.controller';
import { AiAssistantService } from './ai-assistant.service';
import {
  AI_PROVIDER,
  DeterministicAssistantProvider,
} from './provider.adapter';

@Module({
  imports: [DashboardModule],
  controllers: [AiAssistantController],
  providers: [
    AiAssistantService,
    {
      provide: AI_PROVIDER,
      useClass: DeterministicAssistantProvider,
    },
  ],
  exports: [AiAssistantService],
})
export class AiAssistantModule {}
