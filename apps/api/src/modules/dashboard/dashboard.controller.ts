import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  DashboardDateRangeSchema,
  DashboardInventoryQuerySchema,
  DashboardOrdersQuerySchema,
  DashboardRevenueQuerySchema,
} from '@repo/types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Dashboard KPI summary' })
  summary(
    @Query(new ZodValidationPipe(DashboardDateRangeSchema)) query: unknown,
  ) {
    return this.dashboard.summary(query);
  }

  @Get('revenue')
  @ApiOperation({ summary: 'Revenue time series with optional comparison' })
  revenue(
    @Query(new ZodValidationPipe(DashboardRevenueQuerySchema)) query: unknown,
  ) {
    return this.dashboard.revenue(query);
  }

  @Get('orders')
  @ApiOperation({ summary: 'Order analytics: statuses, branches, products, customers' })
  orders(
    @Query(new ZodValidationPipe(DashboardOrdersQuerySchema)) query: unknown,
  ) {
    return this.dashboard.orders(query);
  }

  @Get('inventory')
  @ApiOperation({ summary: 'Inventory value and stock alerts' })
  inventory(
    @Query(new ZodValidationPipe(DashboardInventoryQuerySchema)) query: unknown,
  ) {
    return this.dashboard.inventory(query);
  }
}
