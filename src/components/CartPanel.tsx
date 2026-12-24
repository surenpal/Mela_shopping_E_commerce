import { Link } from 'react-router';
import { useCart } from '../api/cart';
import { money } from '../format';
import CartLines from './CartLines';
import Problem from './Problem';

// The inside of the cart. The drawer and the cart page both show it.
export default function CartPanel() {
  const { data: cart, error, refetch } = useCart();
  if (error && !cart) return <Problem error={error} onRetry={() => void refetch()} />;
  if (!cart) return <p className="px-6 py-5 text-mute">Opening your cart…</p>;

  const missing = cart.freeShippingFrom - cart.subtotal;
  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 pb-5">
        {cart.items.length ? (
          <CartLines items={cart.items} currency={cart.currency} />
        ) : (
          <div className="flex flex-col items-start gap-4">
            <p className="text-lg">Your cart is empty.</p>
            <Link to="/products" className="btn">
              See all products
            </Link>
          </div>
        )}
      </div>
      {cart.items.length > 0 && (
        <div className="flex flex-col gap-3.5 border-t-[1.5px] border-line px-6 pt-5 pb-6">
          <span>{missing > 0 ? `${money(missing, cart.currency)} more for free shipping` : 'Shipping is free on this order'}</span>
          <div className="h-2 overflow-hidden rounded bg-line" aria-hidden="true">
            <div className="h-full rounded bg-sun transition-[width] duration-500" style={{ width: `${Math.min(100, (cart.subtotal / cart.freeShippingFrom) * 100)}%` }} />
          </div>
          <div className="flex items-center justify-between">
            <b>Items</b>
            <span className="text-xl font-bold tracking-tight">{money(cart.subtotal, cart.currency)}</span>
          </div>
          <Link to="/checkout" className="btn-pay">
            Go to checkout
          </Link>
        </div>
      )}
    </>
  );
}
