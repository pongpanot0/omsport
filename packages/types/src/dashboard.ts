import { z } from 'zod';
import { DecimalStringSchema } from './pagination';
import { OrderStatusSchema } from './enums';

export const DashboardGranularitySchema = z.enum(['day', 'month']);
export type DashboardGranularity = z.infer<typeof DashboardGranularitySchema>;

export const DashboardDateRangeSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  branchId: z.string().uuid().optional(),
});
export type DashboardDateRange = z.infer<typeof DashboardDateRangeSchema>;

export const DashboardRevenueQuerySchema = DashboardDateRangeSchema.extend({
  granularity: DashboardGranularitySchema.default('day'),
  compare: z
    .enum(['none', 'previous_period', 'previous_year'])
    .default('previous_year'),
});
export type DashboardRevenueQuery = z.infer<typeof DashboardRevenueQuerySchema>;

export const DashboardOrdersQuerySchema = DashboardDateRangeSchema;
export type DashboardOrdersQuery = z.infer<typeof DashboardOrdersQuerySchema>;

export const DashboardInventoryQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
});
export type DashboardInventoryQuery = z.infer<
  typeof DashboardInventoryQuerySchema
>;

export const DashboardSummarySchema = z.object({
  totalRevenue: DecimalStringSchema,
  totalOrders: z.number().int(),
  newCustomers: z.number().int(),
  inventoryValue: DecimalStringSchema,
  pendingApprovals: z.number().int(),
  currency: z.string(),
  period: z.object({
    from: z.string(),
    to: z.string(),
  }),
});
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;

export const RevenuePointSchema = z.object({
  date: z.string(),
  revenue: DecimalStringSchema,
  previousRevenue: DecimalStringSchema.optional(),
});
export type RevenuePoint = z.infer<typeof RevenuePointSchema>;

export const DashboardRevenueSchema = z.object({
  granularity: DashboardGranularitySchema,
  currency: z.string(),
  series: z.array(RevenuePointSchema),
  total: DecimalStringSchema,
  previousTotal: DecimalStringSchema.optional(),
});
export type DashboardRevenue = z.infer<typeof DashboardRevenueSchema>;

export const OrderStatusCountSchema = z.object({
  status: OrderStatusSchema,
  count: z.number().int(),
});
export type OrderStatusCount = z.infer<typeof OrderStatusCountSchema>;

export const BranchSalesSchema = z.object({
  branchId: z.string().uuid(),
  branchName: z.string(),
  revenue: DecimalStringSchema,
  orderCount: z.number().int(),
});
export type BranchSales = z.infer<typeof BranchSalesSchema>;

export const TopProductSchema = z.object({
  productId: z.string().uuid(),
  sku: z.string(),
  name: z.string(),
  quantitySold: z.number().int(),
  revenue: DecimalStringSchema,
});
export type TopProduct = z.infer<typeof TopProductSchema>;

export const CustomerRankingSchema = z.object({
  customerId: z.string().uuid(),
  customerCode: z.string(),
  name: z.string(),
  orderCount: z.number().int(),
  revenue: DecimalStringSchema,
});
export type CustomerRanking = z.infer<typeof CustomerRankingSchema>;

export const DashboardOrdersSchema = z.object({
  byStatus: z.array(OrderStatusCountSchema),
  completed: z.number().int(),
  pending: z.number().int(),
  cancelled: z.number().int(),
  salesByBranch: z.array(BranchSalesSchema),
  topProducts: z.array(TopProductSchema),
  customerRanking: z.array(CustomerRankingSchema),
  currency: z.string(),
});
export type DashboardOrders = z.infer<typeof DashboardOrdersSchema>;

export const LowStockProductSchema = z.object({
  productId: z.string().uuid(),
  sku: z.string(),
  name: z.string(),
  branchId: z.string().uuid(),
  branchName: z.string(),
  availableQuantity: z.number().int(),
  reorderLevel: z.number().int(),
});
export type LowStockProduct = z.infer<typeof LowStockProductSchema>;

export const DashboardInventorySchema = z.object({
  inventoryValue: DecimalStringSchema,
  lowStock: z.array(LowStockProductSchema),
  outOfStock: z.array(LowStockProductSchema),
  currency: z.string(),
});
export type DashboardInventory = z.infer<typeof DashboardInventorySchema>;
