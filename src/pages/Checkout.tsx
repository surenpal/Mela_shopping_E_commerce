import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCart, useCheckout, usePay, usePaymentStatus } from '../api/cart';
import CartLines from '../components/CartLines';
import Problem from '../components/Problem';
import { money } from '../format';

function Field({ label, name, ...input }: { label: string; name: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-[15px] font-semibold">
        {label}
      </label>
      <input id={name} name={name} required maxLength={200} className="input" {...input} />
    </div>
  );
}

export default function Checkout() {
  const navigate = useNavigate();
  const { data: cart, error, refetch } = useCart();
  const checkout = useCheckout();
  const pay = usePay();
  const { data: payment } = usePaymentStatus();
  // One key per visit to this page. If the button is pressed twice, the server still makes one order.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name)).trim();
    checkout.mutate(
      {
        idempotencyKey,
        email: text('email'),
        shipTo: { name: text('name'), address: text('address'), city: text('city'), postalCode: text('postalCode'), country: text('country'), phone: text('phone') },
      },
      {
        onSuccess: ({ publicId }) => {
          const openOrder = () => navigate(`/order/${publicId}`, { replace: true });
          // If the payment page does not open, the order page has a button to try again.
          if (payment?.enabled) pay.mutate(publicId, { onError: openOrder });
          else openOrder();
        },
      },
    );
  };

  const busy = checkout.isPending || checkout.isSuccess;
  if (error && !cart) {
    return (
      <div className="wrap py-9">
        <Problem error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (cart && !cart.items.length && !busy) {
    return (
      <div className="wrap flex flex-col items-start gap-5 py-9">
        <title>Checkout | Mela</title>
        <h1 className="title">Your cart is empty</h1>
        <Link to="/products" className="btn">
          See all products
        </Link>
      </div>
    );
  }

  return (
    <div className="wrap grid items-start gap-[clamp(28px,5vw,80px)] pt-9 pb-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <title>Checkout | Mela</title>
      <div>
        <h1 className="title mb-6">Checkout</h1>
        <form onSubmit={submit} className="flex flex-col gap-4.5">
          <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} />
          <Field label="Full name" name="name" autoComplete="name" />
          <Field label="Address" name="address" autoComplete="street-address" />
          <div className="grid grid-cols-2 gap-3.5">
            <Field label="City" name="city" autoComplete="address-level2" />
            <Field label="Postal code" name="postalCode" autoComplete="postal-code" maxLength={20} />
          </div>
          <Field label="Country" name="country" autoComplete="country-name" />
          <Field label="Phone for the courier" name="phone" type="tel" autoComplete="tel" minLength={5} maxLength={30} />
          <div className="rounded-2xl bg-mist p-4.5">
            <b>Payment</b>
            <p className="mt-1 text-mute">
              {payment?.enabled
                ? 'You pay by card on the next page, which belongs to Stripe. This is a test: use card 4242 4242 4242 4242 with any future date and any CVC. No real money moves.'
                : 'Card payment is not switched on yet. You can place an order, and nothing is charged.'}
            </p>
          </div>
          {checkout.isError && (
            <p role="alert" className="font-semibold text-alert">
              {checkout.error.message}
            </p>
          )}
          <button type="submit" className="btn-pay" disabled={!cart || !payment || busy}>
            {busy ? 'One moment…' : `${payment?.enabled ? 'Continue to payment' : 'Place order'}${cart ? `, ${money(cart.total, cart.currency)}` : ''}`}
          </button>
        </form>
      </div>
      {cart && cart.items.length > 0 && (
        <section aria-label="Your order" className="flex flex-col gap-4.5 rounded-3xl bg-mist p-[26px]">
          <h2 className="text-xl font-bold">Your order</h2>
          <CartLines items={cart.items} currency={cart.currency} />
          <dl className="[&>div]:flex [&>div]:justify-between [&>div]:py-1">
            <div>
              <dt>Items</dt>
              <dd>{money(cart.subtotal, cart.currency)}</dd>
            </div>
            <div>
              <dt>Shipping</dt>
              <dd>{cart.shipping ? money(cart.shipping, cart.currency) : 'Free'}</dd>
            </div>
            <div className="pt-3! text-2xl font-bold tracking-tight">
              <dt>Total</dt>
              <dd>{money(cart.total, cart.currency)}</dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
