import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApprovalDecisionInputSchema,
  CreateApprovalWorkflowSchema,
  ListApprovalsQuerySchema,
  RejectApprovalInputSchema,
  UpdateApprovalWorkflowSchema,
} from '@repo/types';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApprovalsService } from './approvals.service';

@ApiTags('approvals')
@ApiBearerAuth()
@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  // Workflow management (OWNER/ADMIN only)

  @Get('workflows')
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'List approval workflows' })
  listWorkflows() {
    return this.approvals.listWorkflows();
  }

  @Post('workflows')
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Create approval workflow with steps' })
  createWorkflow(
    @Body(new ZodValidationPipe(CreateApprovalWorkflowSchema)) body: unknown,
  ) {
    return this.approvals.createWorkflow(body);
  }

  @Get('workflows/:id')
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Get approval workflow detail' })
  getWorkflow(@Param('id', ParseUUIDPipe) id: string) {
    return this.approvals.getWorkflow(id);
  }

  @Patch('workflows/:id')
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Update approval workflow (steps replaced atomically)' })
  updateWorkflow(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateApprovalWorkflowSchema)) body: unknown,
  ) {
    return this.approvals.updateWorkflow(id, body);
  }

  @Delete('workflows/:id')
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Deactivate approval workflow' })
  deleteWorkflow(@Param('id', ParseUUIDPipe) id: string) {
    return this.approvals.deleteWorkflow(id);
  }

  // Request queue & decisions

  @Get('requests')
  @ApiOperation({ summary: 'List approval requests (defaults to actionable pending queue)' })
  listRequests(
    @Query(new ZodValidationPipe(ListApprovalsQuerySchema)) query: unknown,
  ) {
    return this.approvals.listRequests(query);
  }

  @Get('requests/:id')
  @ApiOperation({ summary: 'Get approval request detail' })
  getRequest(@Param('id', ParseUUIDPipe) id: string) {
    return this.approvals.getRequest(id);
  }

  @Post('requests/:id/approve')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Approve the current step of an approval request' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ApprovalDecisionInputSchema)) body: unknown,
  ) {
    return this.approvals.approve(id, body);
  }

  @Post('requests/:id/reject')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Reject an approval request (comment required)' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(RejectApprovalInputSchema)) body: unknown,
  ) {
    return this.approvals.reject(id, body);
  }
}
