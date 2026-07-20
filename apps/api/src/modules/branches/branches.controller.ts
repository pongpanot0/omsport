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
  CreateBranchSchema,
  ListBranchesQuerySchema,
  UpdateBranchSchema,
} from '@repo/types';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchesService } from './branches.service';

@ApiTags('branches')
@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  @ApiOperation({ summary: 'List branches' })
  list(@Query(new ZodValidationPipe(ListBranchesQuerySchema)) query: unknown) {
    return this.branches.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get branch by id' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.branches.getById(id);
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Create branch' })
  create(@Body(new ZodValidationPipe(CreateBranchSchema)) body: unknown) {
    return this.branches.create(body);
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Update branch' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateBranchSchema)) body: unknown,
  ) {
    return this.branches.update(id, body);
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Delete or deactivate branch' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.branches.remove(id);
  }
}
