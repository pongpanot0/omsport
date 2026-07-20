'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { PageHeader } from '@/components/shared/filter-dropdown';
import { ApiError } from '@/lib/api-client';
import { useBranches } from '@/features/branches/hooks/use-branches';
import { useCustomers } from '@/features/customers/hooks/use-customers';
import { useCreateOrder } from '@/features/orders/hooks/use-orders';
import { useProducts } from '@/features/products/hooks/use-products';

type LineItem = {
  productId: string;
  quantity: number;
};

function formatMoney(value: number) {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function CreateOrderClient() {
  const router = useRouter();

  const [customerId, setCustomerId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [productToAdd, setProductToAdd] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [notes, setNotes] = useState('');

  const customersQuery = useCustomers({
    pageSize: 100,
    status: 'ACTIVE',
  });

  const branchesQuery = useBranches({ pageSize: 100 });

  const productsQuery = useProducts({
    pageSize: 100,
    status: 'ACTIVE',
  });

  const products = productsQuery.data?.data ?? [];
  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );

  // Client-side preview mirroring the API's calculateOrderTotals logic.
  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, item) => {
      const product = productById.get(item.productId);
      return sum + (product ? Number(product.sellPrice) * item.quantity : 0);
    }, 0);
    const discount = Math.max(Number(discountAmount) || 0, 0);
    const taxable = Math.max(subtotal - discount, 0);
    const rate = Math.max(Number(taxRate) || 0, 0);
    const taxAmount = Math.round(taxable * rate) / 100;
    const total = taxable + taxAmount;
    return { subtotal, discount, taxable, taxAmount, total };
  }, [items, productById, discountAmount, taxRate]);

  const createMutation = useCreateOrder({
    onSuccess: (order) => {
      toast.success(`Order ${order.orderNumber} created`);
      router.push(`/orders/${order.id}`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to create order',
      );
    },
  });

  const addProduct = (productId: string) => {
    if (!productId) return;
    setItems((current) => {
      const existing = current.find((item) => item.productId === productId);
      if (existing) {
        return current.map((item) =>
          item.productId === productId
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...current, { productId, quantity: 1 }];
    });
    setProductToAdd('');
  };

  const updateQuantity = (productId: string, quantity: number) => {
    setItems((current) =>
      current.map((item) =>
        item.productId === productId ? { ...item, quantity } : item,
      ),
    );
  };

  const removeItem = (productId: string) => {
    setItems((current) =>
      current.filter((item) => item.productId !== productId),
    );
  };

  const canSubmit =
    !!customerId &&
    !!branchId &&
    items.length > 0 &&
    items.every((item) => item.quantity >= 1);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    createMutation.mutate({
      customerId,
      branchId,
      discountAmount: String(Number(discountAmount) || 0),
      taxRate: String(Number(taxRate) || 0),
      notes: notes.trim() || null,
      items: items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="New order"
        description="Create a draft order for a customer"
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/orders">
              <ArrowLeft className="h-4 w-4" />
              Back to orders
            </Link>
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Order details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Customer</Label>
                  <select
                    required
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                  >
                    <option value="">Select customer…</option>
                    {(customersQuery.data?.data ?? []).map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name} ({customer.customerCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Branch</Label>
                  <select
                    required
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                  >
                    <option value="">Select branch…</option>
                    {(branchesQuery.data?.data ?? []).map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name} ({branch.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Notes</Label>
                <Textarea
                  rows={2}
                  placeholder="Optional notes for this order…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Items</CardTitle>
              <CardDescription>
                Add products and quantities to this order
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={productToAdd}
                  onChange={(e) => setProductToAdd(e.target.value)}
                  disabled={products.length === 0}
                >
                  <option value="">
                    {products.length === 0
                      ? 'No active products available…'
                      : 'Select product to add…'}
                  </option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.sku} — {product.name} (
                      {formatMoney(Number(product.sellPrice))})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!productToAdd}
                  onClick={() => addProduct(productToAdd)}
                >
                  Add
                </Button>
              </div>
              {products.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Only Active products can be ordered.{' '}
                  <Link href="/products" className="underline underline-offset-2">
                    Open products
                  </Link>{' '}
                  and set status to Active.
                </p>
              ) : null}

              {items.length === 0 ? (
                <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No items yet. Add at least one product.
                </p>
              ) : (
                <div className="divide-y">
                  {items.map((item) => {
                    const product = productById.get(item.productId);
                    const unitPrice = product
                      ? Number(product.sellPrice)
                      : 0;
                    return (
                      <div
                        key={item.productId}
                        className="flex flex-wrap items-center gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {product?.name ?? item.productId}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {product?.sku} · {formatMoney(unitPrice)} /{' '}
                            {product?.unit ?? 'unit'}
                          </p>
                        </div>
                        <Input
                          type="number"
                          min={1}
                          step={1}
                          className="w-24"
                          value={item.quantity}
                          onChange={(e) =>
                            updateQuantity(
                              item.productId,
                              Math.max(1, Math.floor(Number(e.target.value) || 1)),
                            )
                          }
                        />
                        <span className="w-28 text-right text-sm font-medium">
                          {formatMoney(unitPrice * item.quantity)}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => removeItem(item.productId)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Totals</CardTitle>
              <CardDescription>Preview before submitting</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Discount amount</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Tax rate (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2 border-t pt-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatMoney(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Discount</span>
                  <span>−{formatMoney(totals.discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Tax ({Number(taxRate) || 0}%)
                  </span>
                  <span>{formatMoney(totals.taxAmount)}</span>
                </div>
                <div className="flex justify-between border-t pt-2 text-base font-semibold">
                  <span>Total</span>
                  <span>{formatMoney(totals.total)}</span>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={!canSubmit || createMutation.isPending}
              >
                {createMutation.isPending ? 'Creating…' : 'Create order'}
              </Button>
              {!canSubmit ? (
                <p className="text-xs text-muted-foreground">
                  Select a customer, a branch, and add at least one item.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
