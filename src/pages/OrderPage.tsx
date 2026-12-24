import { Link, useParams, useSearchParams } from 'react-router';
import { useOrder, usePay, usePaymentStatus } from '../api/cart';
import { ApiError } from '../api/client';
import Problem from '../components/Problem';
import { money } from '../format';
import NotFound from './NotFound';

const steps = [
  ['paid', 'Paid'],
  ['packed', 'Packed'],
  ['shipped', 'Shipped'],
  ['delivered', 'At your door'],
] as const;

const headings = {
  pending: 'Order saved.',
  paid: 'Paid. Packing it now.',
  packed: 'Packed and ready to go.',
  shipped: 'On its way.',
  delivered: 'Delivered.',
  cancelled: 'Order cancelled.',
  refunded: 'Order refunded.',
};

export default function OrderPage() {
  const { publicId = '' } = useParams();
  const [params] = useSearchParams();
  const returned = params.get('from') === 'payment';
  const { data: order, error, refetch } = useOrder(publicId, returned);
  const { data: payment } = usePaymentStatus();
  const pay = usePay();

  if (error instanceof ApiError && error.status < 500) return <NotFound />;
  if (error && !order) {
    return (
      <div className="wrap py-10">
        <Problem error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!order) return <p className="wrap py-14 text-mute">Opening your order…</p>;

  const checking = returned && order.status === 'pending';
  const reached = steps.findIndex(([status]) => status === order.status);
  const held = order.heldUntil && new Date(order.heldUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <div className="wrap flex flex-col gap-8 pt-14 pb-24">
      <title>Your order | Mela</title>
      <h1 className="text-[clamp(46px,8vw,120px)] leading-[0.9] font-extrabold tracking-[-0.065em] text-forest">{checking ? 'Checking your payment…' : headings[order.status]}</h1>
      {checking && <p className="max-w-[60ch] text-xl">This page changes by itself when the answer arrives. You do not need to pay again.</p>}
      {order.status === 'pending' && !checking && payment && (
        <div className="flex flex-col items-start gap-5">
          <p className="max-w-[60ch] text-xl">
            {held && `Your items are held for you until ${held}. `}
            {payment.enabled ? 'Pay before then to keep them.' : 'Card payment is not switched on yet, so nothing was charged. Keep this page’s link to check your order again.'}
          </p>
          {payment.enabled && (
            <button type="button" className="btn-pay max-w-[420px]" disabled={pay.isPending || pay.isSuccess} onClick={() => pay.mutate(publicId)}>
              {pay.isPending || pay.isSuccess ? 'One moment…' : `Pay ${money(order.total, order.currency)}`}
            </button>
          )}
          {pay.isError && (
            <p role="alert" className="font-semibold text-alert">
              {pay.error.message}
            </p>
          )}
        </div>
      )}
      {order.status === 'paid' && <p className="max-w-[60ch] text-xl">Thank you. Keep this page’s link to follow your order.</p>}
      {order.status === 'cancelled' && <p className="max-w-[60ch] text-xl">It was not paid in time, so the items went back on the shelf. If you paid late, the money goes back to your card.</p>}
      {reached >= 0 && (
        <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {steps.map(([status, name], index) => (
            <li key={status} aria-current={index === reached ? 'step' : undefined} className={`min-h-28 rounded-[18px] p-4.5 font-semibold ${index <= reached ? 'bg-sun' : 'bg-mist'}`}>
              {name}
            </li>
          ))}
        </ol>
      )}
      <section aria-label="What you ordered" className="max-w-[640px] rounded-3xl bg-mist p-[26px]">
        <ul className="flex flex-col gap-2.5">
          {order.items.map((item) => (
            <li key={item.title} className="flex justify-between gap-5">
              <span>
                {item.title}
                {item.quantity > 1 && ` × ${item.quantity}`}
              </span>
              <span>{money(item.unitPrice * item.quantity, order.currency)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-5">
            <span>Shipping</span>
            <span>{order.shipping ? money(order.shipping, order.currency) : 'Free'}</span>
          </li>
          <li className="flex justify-between gap-5 pt-2 text-2xl font-bold tracking-tight">
            <span>Total</span>
            <span>{money(order.total, order.currency)}</span>
          </li>
        </ul>
      </section>
      <div>
        <Link to="/products" className="btn">
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
