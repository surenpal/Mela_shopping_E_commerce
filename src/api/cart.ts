import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Cart } from '../../server/src/routes/cart.ts';
import type { CheckoutForm, Order } from '../../server/src/routes/orders.ts';
import type { PaymentStatus } from '../../server/src/routes/payments.ts';
import { api } from './client';

export type CartItem = Cart['items'][number];

export const useCart = () => useQuery({ queryKey: ['cart'], queryFn: ({ signal }) => api<Cart>('/cart', 'GET', undefined, signal) });

function withQuantity(cart: Cart, changed: CartItem): Cart {
  const known = cart.items.some((item) => item.variantId === changed.variantId);
  const items = (known ? cart.items.map((item) => (item.variantId === changed.variantId ? changed : item)) : [...cart.items, changed]).filter(
    (item) => item.quantity > 0,
  );
  return { ...cart, items, subtotal: items.reduce((sum, item) => sum + item.price * item.quantity, 0) };
}

// The number on the page changes at once, before the server answers.
export function useSetQuantity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['cart'],
    // One change at a time, so quick clicks reach the server in order.
    scope: { id: 'cart' },
    mutationFn: ({ variantId, quantity }: CartItem) => api<Cart>(`/cart/items/${variantId}`, 'PUT', { quantity }),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: ['cart'] });
      const before = queryClient.getQueryData<Cart>(['cart']);
      if (before) queryClient.setQueryData(['cart'], withQuantity(before, item));
      return { before };
    },
    // Undo if the server says no.
    onError: (_error, _item, saved) => queryClient.setQueryData(['cart'], saved?.before),
    // The last change ends with the server's own numbers.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ['cart'] }) === 1) return queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
  });
}

// No instant answer here: guessing about an order is worse than a short wait.
export function useCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (form: CheckoutForm) => api<{ publicId: string }>('/checkout', 'POST', form),
    // Stock changed, and the cart is either empty or no longer correct.
    onSettled: () => Promise.all(['cart', 'products', 'product'].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  });
}

// `returned` means the visitor just came back from the payment page, so the server asks Stripe for the result.
export const useOrder = (publicId: string, returned: boolean) =>
  useQuery({
    queryKey: ['order', publicId, returned],
    queryFn: ({ signal }) => {
      const path = `/orders/${encodeURIComponent(publicId)}`;
      return returned ? api<Order>(`${path}/check-payment`, 'POST', undefined, signal) : api<Order>(path, 'GET', undefined, signal);
    },
    // Ask again while the answer from the bank is on its way.
    refetchInterval: ({ state }) => (returned && state.data?.status === 'pending' ? 4000 : false),
  });

export const usePaymentStatus = () =>
  useQuery({ queryKey: ['payments'], queryFn: ({ signal }) => api<PaymentStatus>('/payments', 'GET', undefined, signal), staleTime: 300_000 });

// Moves the browser to Stripe's payment page.
export const usePay = () =>
  useMutation({
    mutationFn: (publicId: string) => api<{ url: string }>(`/orders/${publicId}/pay`, 'POST'),
    onSuccess: ({ url }, publicId) => {
      // The browser's back button should open the order, not the finished checkout form.
      window.history.replaceState(null, '', `/order/${publicId}`);
      window.location.assign(url);
    },
  });
