import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateOrderSchema,
  ListOrdersQuerySchema,
  OrderTransitionSchema,
  UpdateOrderSchema,
} from '@repo/types';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List orders' })
  list(@Query(new ZodValidationPipe(ListOrdersQuerySchema)) query: unknown) {
    return this.orders.list(query);
  }

  @Post()
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Create draft order' })
  create(@Body(new ZodValidationPipe(CreateOrderSchema)) body: unknown) {
    return this.orders.create(body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order detail' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getById(id);
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Update draft order' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateOrderSchema)) body: unknown,
  ) {
    return this.orders.update(id, body);
  }

  @Post(':id/submit')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Submit order for approval and reserve stock' })
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(OrderTransitionSchema)) body: unknown,
  ) {
    return this.orders.submit(id, body);
  }

  @Post(':id/approve')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Approve order' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(OrderTransitionSchema)) body: unknown,
  ) {
    return this.orders.approve(id, body);
  }

  @Post(':id/reject')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Reject order and release reservation' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(OrderTransitionSchema)) body: unknown,
  ) {
    return this.orders.reject(id, body);
  }

  @Post(':id/start-processing')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Start processing approved order' })
  startProcessing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(OrderTransitionSchema)) body: unknown,
  ) {
    return this.orders.startProcessing(id, body);
  }

  @Post(':id/complete')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Complete order and fulfill stock' })
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(OrderTransitionSchema)) body: unknown,
  ) {
    return this.orders.complete(id, body);
  }

  @Post(':id/cancel')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Cancel order' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(OrderTransitionSchema)) body: unknown,
  ) {
    return this.orders.cancel(id, body);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Order status history' })
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.history(id);
  }
}
