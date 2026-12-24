import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { CategoryList, ProductList, ProductPage } from '../../server/src/routes/catalog.ts';
import { api } from './client';

export type { ProductCard, ProductPage, Variant } from '../../server/src/routes/catalog.ts';

export type ProductFilters = {
  q?: string;
  category?: string;
  maxPrice?: number;
  inStock?: boolean;
  sort?: string;
  page?: number;
  perPage?: number;
};

export function useProducts(filters: ProductFilters, enabled = true) {
  const used = Object.entries(filters).filter(([, value]) => value !== undefined && value !== '' && value !== false);
  const query = new URLSearchParams(used.map(([key, value]) => [key, String(value)])).toString();
  return useQuery({
    queryKey: ['products', query],
    queryFn: ({ signal }) => api<ProductList>(`/products?${query}`, 'GET', undefined, signal),
    enabled,
    // Keep the old list on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export const useProduct = (slug: string) =>
  useQuery({
    queryKey: ['product', slug],
    queryFn: ({ signal }) => api<ProductPage>(`/products/${encodeURIComponent(slug)}`, 'GET', undefined, signal),
  });

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: ({ signal }) => api<CategoryList>('/categories', 'GET', undefined, signal), staleTime: 300_000 });
