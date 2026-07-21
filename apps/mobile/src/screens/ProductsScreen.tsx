import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { productsApi } from '../api/business';
import {
  Card,
  EmptyState,
  ErrorState,
  formatMoney,
  LoadingState,
  MetaRow,
  RefreshScroll,
  Screen,
  SearchField,
  StatusPill,
} from '../components/ui';
import { colors } from '../theme';

export function ProductsScreen({
  onBack,
  onOpenProduct,
}: {
  onBack: () => void;
  onOpenProduct: (productId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const productsQuery = useQuery({
    queryKey: ['products', 'list', search],
    queryFn: () =>
      productsApi.list({
        pageSize: 50,
        search: search.trim() || undefined,
      }),
  });

  return (
    <Screen onBack={onBack} title="Products">
      <SearchField
        onChangeText={setSearch}
        placeholder="Search products"
        value={search}
      />
      {productsQuery.isLoading ? <LoadingState /> : null}
      {productsQuery.isError ? (
        <ErrorState
          message={
            productsQuery.error instanceof Error
              ? productsQuery.error.message
              : 'Failed to load products'
          }
          onRetry={() => void productsQuery.refetch()}
        />
      ) : null}
      {!productsQuery.isLoading && !productsQuery.isError ? (
        <RefreshScroll
          contentContainerStyle={styles.list}
          onRefresh={() => void productsQuery.refetch()}
          refreshing={productsQuery.isRefetching}
        >
          {(productsQuery.data?.data ?? []).map((product) => (
            <Card
              key={product.id}
              onPress={() => onOpenProduct(product.id)}
            >
              <Text style={styles.sku}>{product.sku}</Text>
              <Text style={styles.name}>{product.name}</Text>
              <Text style={styles.meta}>
                {formatMoney(product.sellPrice)} · {product.unit}
                {product.category?.name ? ` · ${product.category.name}` : ''}
              </Text>
              <StatusPill status={product.status} />
            </Card>
          ))}
          {!productsQuery.data?.data.length ? (
            <EmptyState title="No products found" />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

export function ProductDetailScreen({
  productId,
  onBack,
}: {
  productId: string;
  onBack: () => void;
}) {
  const productQuery = useQuery({
    queryKey: ['products', 'detail', productId],
    queryFn: () => productsApi.get(productId),
  });
  const product = productQuery.data;

  return (
    <Screen onBack={onBack} title={product?.name ?? 'Product'}>
      {productQuery.isLoading ? <LoadingState /> : null}
      {productQuery.isError ? (
        <ErrorState
          message={
            productQuery.error instanceof Error
              ? productQuery.error.message
              : 'Failed to load product'
          }
          onRetry={() => void productQuery.refetch()}
        />
      ) : null}
      {product ? (
        <RefreshScroll
          onRefresh={() => void productQuery.refetch()}
          refreshing={productQuery.isRefetching}
        >
          <Card>
            <StatusPill status={product.status} />
            <MetaRow label="SKU" value={product.sku} />
            <MetaRow label="Unit" value={product.unit} />
            <MetaRow
              label="Sell price"
              value={formatMoney(product.sellPrice)}
            />
            <MetaRow
              label="Cost price"
              value={formatMoney(product.costPrice)}
            />
            <MetaRow
              label="Category"
              value={product.category?.name ?? '—'}
            />
            <MetaRow
              label="Total stock"
              value={
                product.totalStock !== undefined
                  ? String(product.totalStock)
                  : '—'
              }
            />
            {product.description ? (
              <MetaRow label="Description" value={product.description} />
            ) : null}
          </Card>

          <Text style={styles.section}>Branch stock</Text>
          {(product.inventories ?? []).map((row) => (
            <Card key={row.id}>
              <Text style={styles.name}>
                {row.branch?.name ?? row.branchId}
              </Text>
              <Text style={styles.meta}>
                On hand {row.quantityOnHand} · Reserved {row.reservedQuantity} ·
                Available {row.availableQuantity}
              </Text>
            </Card>
          ))}
          {!product.inventories?.length ? (
            <EmptyState title="No branch inventory rows" />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

export function CategoriesScreen({ onBack }: { onBack: () => void }) {
  const categoriesQuery = useQuery({
    queryKey: ['categories', 'list'],
    queryFn: productsApi.categories,
  });

  return (
    <Screen onBack={onBack} title="Categories">
      {categoriesQuery.isLoading ? <LoadingState /> : null}
      {categoriesQuery.isError ? (
        <ErrorState
          message={
            categoriesQuery.error instanceof Error
              ? categoriesQuery.error.message
              : 'Failed to load categories'
          }
          onRetry={() => void categoriesQuery.refetch()}
        />
      ) : null}
      {!categoriesQuery.isLoading && !categoriesQuery.isError ? (
        <RefreshScroll
          onRefresh={() => void categoriesQuery.refetch()}
          refreshing={categoriesQuery.isRefetching}
        >
          {(categoriesQuery.data ?? []).map((category) => (
            <Card key={category.id}>
              <Text style={styles.name}>{category.name}</Text>
              {category.description ? (
                <Text style={styles.meta}>{category.description}</Text>
              ) : null}
            </Card>
          ))}
          {!categoriesQuery.data?.length ? (
            <EmptyState title="No categories" />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: 10 },
  meta: { color: colors.muted, fontSize: 13 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  section: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 8,
  },
  sku: { color: colors.primaryText, fontSize: 12, fontWeight: '700' },
});
