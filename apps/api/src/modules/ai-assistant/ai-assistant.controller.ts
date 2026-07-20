import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateAiConversationSchema,
  CreateAiMessageSchema,
} from '@repo/types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AiAssistantService } from './ai-assistant.service';

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiAssistantController {
  constructor(private readonly assistant: AiAssistantService) {}

  @Get('conversations')
  @ApiOperation({ summary: 'List my AI conversations' })
  listConversations() {
    return this.assistant.listConversations();
  }

  @Post('conversations')
  @ApiOperation({ summary: 'Create an AI conversation' })
  createConversation(
    @Body(new ZodValidationPipe(CreateAiConversationSchema)) body: unknown,
  ) {
    return this.assistant.createConversation(body);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'List messages in a conversation' })
  listMessages(@Param('id', ParseUUIDPipe) id: string) {
    return this.assistant.listMessages(id);
  }

  @Post('conversations/:id/messages')
  @ApiOperation({ summary: 'Ask the AI assistant a question' })
  sendMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CreateAiMessageSchema)) body: unknown,
  ) {
    return this.assistant.sendMessage(id, body);
  }
}
