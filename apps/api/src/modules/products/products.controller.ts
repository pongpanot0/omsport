import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  AdjustInventorySchema,
  CreateCategorySchema,
  CreateProductSchema,
  ListProductsQuerySchema,
  UpdateCategorySchema,
  UpdateProductSchema,
} from '@repo/types';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ProductsService } from './products.service';

@ApiTags('products')
@ApiBearerAuth()
@Controller()
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get('categories')
  @ApiOperation({ summary: 'List categories' })
  listCategories() {
    return this.products.listCategories();
  }

  @Post('categories')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Create category' })
  createCategory(
    @Body(new ZodValidationPipe(CreateCategorySchema)) body: unknown,
  ) {
    return this.products.createCategory(body);
  }

  @Patch('categories/:id')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Update category' })
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateCategorySchema)) body: unknown,
  ) {
    return this.products.updateCategory(id, body);
  }

  @Delete('categories/:id')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Soft-delete category' })
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.softDeleteCategory(id);
  }

  @Get('products')
  @ApiOperation({ summary: 'List products' })
  list(@Query(new ZodValidationPipe(ListProductsQuerySchema)) query: unknown) {
    return this.products.list(query);
  }

  @Post('products')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Create product' })
  create(@Body(new ZodValidationPipe(CreateProductSchema)) body: unknown) {
    return this.products.create(body);
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Get product detail' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.getById(id);
  }

  @Get('products/:id/activity')
  @ApiOperation({ summary: 'Product activity timeline' })
  listActivity(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.listActivity(id);
  }

  @Patch('products/:id')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Update product' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateProductSchema)) body: unknown,
  ) {
    return this.products.update(id, body);
  }

  @Delete('products/:id')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Soft-delete product' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.softDelete(id);
  }

  @Get('products/:id/orders')
  @ApiOperation({ summary: 'Related orders for product' })
  relatedOrders(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: unknown,
  ) {
    return this.products.listRelatedOrders(id, query);
  }

  @Get('inventory')
  @ApiOperation({ summary: 'List inventory rows' })
  listInventory(@Query('productId') productId?: string) {
    return this.products.listInventory(productId);
  }

  @Post('inventory/import')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Import branch inventory from CSV' })
  importInventory(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('A CSV file is required');
    }
    if (
      file.mimetype !== 'text/csv' &&
      file.mimetype !== 'application/vnd.ms-excel' &&
      !file.originalname.toLowerCase().endsWith('.csv')
    ) {
      throw new BadRequestException('Only CSV files are allowed');
    }
    return this.products.importInventoryCsv(file.buffer.toString('utf8'));
  }

  @Get('inventory/:productId/branches')
  @ApiOperation({ summary: 'Inventory by branch for a product' })
  productInventory(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.products.listInventory(productId);
  }

  @Post('inventory/:productId/:branchId/adjustments')
  @Roles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Adjust branch stock' })
  adjust(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(AdjustInventorySchema)) body: unknown,
  ) {
    return this.products.adjustInventory(productId, branchId, body);
  }

  @Get('inventory/:productId/:branchId/movements')
  @ApiOperation({ summary: 'Stock movement history' })
  movements(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    return this.products.listMovements(productId, branchId);
  }
}
