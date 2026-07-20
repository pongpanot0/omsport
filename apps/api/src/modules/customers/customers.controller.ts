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
  CreateCustomerNoteSchema,
  CreateCustomerSchema,
  ListCustomersQuerySchema,
  UpdateCustomerSchema,
} from '@repo/types';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CustomersService } from './customers.service';

@ApiTags('customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @ApiOperation({ summary: 'List customers' })
  list(@Query(new ZodValidationPipe(ListCustomersQuerySchema)) query: unknown) {
    return this.customers.list(query);
  }

  @Post()
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Create customer' })
  create(@Body(new ZodValidationPipe(CreateCustomerSchema)) body: unknown) {
    return this.customers.create(body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get customer detail' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.getById(id);
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Update customer' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateCustomerSchema)) body: unknown,
  ) {
    return this.customers.update(id, body);
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Soft-delete customer' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.softDelete(id);
  }

  @Get(':id/orders')
  @ApiOperation({ summary: 'List customer orders' })
  orders(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: unknown,
  ) {
    return this.customers.listOrders(id, query);
  }

  @Get(':id/notes')
  @ApiOperation({ summary: 'List customer notes' })
  notes(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.listNotes(id);
  }

  @Post(':id/notes')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'STAFF')
  @ApiOperation({ summary: 'Add customer note' })
  addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CreateCustomerNoteSchema)) body: unknown,
  ) {
    return this.customers.addNote(id, body);
  }

  @Get(':id/activity')
  @ApiOperation({ summary: 'Customer activity timeline' })
  activity(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.listActivity(id);
  }
}
