import { Link, useParams } from 'react-router';
import { useOrder } from '../api/cart';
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
  const { data: order, error, refetch } = useOrder(publicId);

  if (error instanceof ApiError && error.status < 500) return <NotFound />;
  if (error && !order) {
    return (
      <div className="wrap py-10">
        <Problem error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!order) return <p className="wrap py-14 text-mute">Opening your order…</p>;

  const reached = steps.findIndex(([status]) => status === order.status);
  const held = order.heldUntil && new Date(order.heldUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <div className="wrap flex flex-col gap-8 pt-14 pb-24">
      <title>Your order | Mela</title>
      <h1 className="text-[clamp(46px,8vw,120px)] leading-[0.9] font-extrabold tracking-[-0.065em] text-forest">{headings[order.status]}</h1>
      {order.status === 'pending' && (
        <p className="max-w-[60ch] text-xl">
          {held && `Your items are held for you until ${held}. `}Card payment is not switched on yet, so nothing was charged. Keep this page’s link to check your order again.
        </p>
      )}
      {order.status === 'cancelled' && <p className="max-w-[60ch] text-xl">It was not paid in time, so the items went back on the shelf. Nothing was charged.</p>}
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
