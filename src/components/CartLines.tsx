import { Link } from 'react-router';
import { useSetQuantity, type CartItem } from '../api/cart';
import { money, optionName } from '../format';
import Picture from './Picture';
import Stepper from './Stepper';

function CartLine({ item, currency }: { item: CartItem; currency: string }) {
  const setQuantity = useSetQuantity();
  const change = (quantity: number) => setQuantity.mutate({ ...item, quantity });

  return (
    <li className="grid grid-cols-[88px_1fr] gap-3.5">
      <Picture image={item.image} tint={item.tint} alt="" className="h-24 w-[88px] rounded-[14px]" />
      <div className="flex flex-col gap-1">
        <div className="flex justify-between gap-2.5 leading-tight font-semibold">
          <Link to={`/product/${item.slug}`} className="hover:underline">
            {item.title}
          </Link>
          <span>{money(item.price * item.quantity, currency)}</span>
        </div>
        <span className="text-mute">{optionName(item.options)}</span>
        {item.quantity > item.available && (
          <p role="alert" className="text-sm font-semibold text-alert">
            {item.available > 0 ? `Only ${item.available} left now.` : 'This sold out.'}{' '}
            <button type="button" className="underline" onClick={() => change(Math.max(item.available, 0))}>
              {item.available > 0 ? `Change to ${item.available}` : 'Remove it'}
            </button>
          </p>
        )}
        {setQuantity.isError && (
          <p role="alert" className="text-sm font-semibold text-alert">
            {setQuantity.error.message}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between">
          <Stepper name={item.title} quantity={item.quantity} max={Math.min(item.available, 99)} onChange={change} />
          <button type="button" className="min-h-11 text-[15px] text-mute underline underline-offset-4" aria-label={`Remove ${item.title}`} onClick={() => change(0)}>
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

export default function CartLines({ items, currency }: { items: CartItem[]; currency: string }) {
  return (
    <ul className="flex flex-col gap-4">
      {items.map((item) => (
        <CartLine key={item.variantId} item={item} currency={currency} />
      ))}
    </ul>
  );
}
